import { accessToken } from "@/lib/spotify-account";
import { requireUser } from "@/lib/supabase/server";

/** Acesso de uma hora para o tocador do navegador. O código de renovação nunca sai do servidor. */
export async function POST(request: Request) {
  // Um site de fora não consegue mandar este cabeçalho sem permissão.
  if (request.headers.get("x-meu-dia") !== "1") return Response.json({ error: "Pedido inválido." }, { status: 400 });
  const supabase = await requireUser();
  const fresh = new URL(request.url).searchParams.get("novo") === "1";
  try {
    const access = await accessToken(supabase, fresh);
    return Response.json(access ?? { error: "desconectado" }, { status: access ? 200 : 409, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("[spotify]", error);
    return Response.json({ error: "Spotify fora do ar." }, { status: 502 });
  }
}
