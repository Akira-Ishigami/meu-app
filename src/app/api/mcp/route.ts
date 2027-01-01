import { getOAuthProtectedResourceMetadataUrl, OAuthError, OAuthErrorCode, requireBearerAuth } from "@modelcontextprotocol/server";
import { createClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { mcpHandler } from "@/lib/assistant/mcp";
import { publicUrl } from "@/lib/public-url";
import { isOwner, supabaseEnv } from "@/lib/supabase/env";

export const maxDuration = 60;

async function verifyAccessToken(token: string) {
  const { url, key } = supabaseEnv();
  const { data } = await createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth.getClaims(token);
  const claims = data?.claims;
  // client_id só existe em token emitido pela tela de autorização; o da sessão do app não serve aqui.
  if (!claims || typeof claims.client_id !== "string" || claims.role !== "authenticated" || !isOwner(claims.sub))
    throw new OAuthError(OAuthErrorCode.InvalidToken, "Token inválido ou vencido.");
  return { token, clientId: claims.client_id, scopes: [], expiresAt: claims.exp };
}

async function handle(request: Request) {
  const auth = await requireBearerAuth({
    verifier: { verifyAccessToken },
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(new URL("/api/mcp", publicUrl(request))),
  })(request);
  if (auth instanceof Response) return auth;
  // O servidor não manda avisos por conta própria: sem conexão aberta à espera, que estourava os 60 s.
  if (request.method === "GET") return new Response(null, { status: 405, headers: { Allow: "POST, DELETE" } });
  // Mostra na tela de conexão que o Claude chegou até aqui. Não atrasa a resposta.
  after(async () => {
    const { url, key, db } = supabaseEnv();
    const { error } = await createClient(url, key, { db, accessToken: async () => auth.token })
      .from("claude_accounts").upsert({ seen_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) console.error("[mcp] uso não registrado:", error.message);
  });
  return mcpHandler.fetch(request, { authInfo: auth });
}

export { handle as DELETE, handle as GET, handle as POST };
