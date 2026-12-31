import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, loginExpired, needsUnlock, UNLOCK_COOKIE, unlockToken } from "@/lib/lock";
import { supabaseEnv } from "@/lib/supabase/env";

const CONSENT_PATH = "/oauth/consent";
const PENDING_COOKIE = "md_connect";

export async function proxy(request: NextRequest) {
  const { url, key } = supabaseEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookieOptions,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  const go = (path: string) => {
    const redirect = NextResponse.redirect(new URL(path, request.url));
    // Pedido de conexão do Claude interrompido pelo login ou bloqueio: guarda para retomar depois.
    const authorization = request.nextUrl.searchParams.get("authorization_id");
    if (request.nextUrl.pathname === CONSENT_PATH && authorization)
      redirect.cookies.set(PENDING_COOKIE, authorization, { ...cookieOptions, maxAge: 600 });
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  };

  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;
  // Estas rotas respondem por conta própria a quem está sem sessão ou bloqueado.
  if (path === "/api/lock") return response;
  // Ações do servidor (POST) conferem sessão e bloqueio em requireSession.
  const isAction = request.method !== "GET" && request.method !== "HEAD";

  if (!data?.claims) return path === "/login" || isAction ? response : go("/login");
  if (loginExpired(data.claims.amr)) {
    await supabase.auth.signOut({ scope: "local" });
    return path === "/login" ? response : go("/login?expirou=1");
  }

  const userId = data.claims.sub;
  if (needsUnlock((name) => request.cookies.get(name)?.value, userId))
    return path === "/bloqueio" || isAction ? response : go("/bloqueio");
  if (path === "/login" || path === "/bloqueio") return isAction ? response : go("/");

  const pending = request.cookies.get(PENDING_COOKIE)?.value;
  if (path === "/" && !isAction && pending) {
    const redirect = go(`${CONSENT_PATH}?authorization_id=${encodeURIComponent(pending)}`);
    redirect.cookies.delete(PENDING_COOKIE);
    redirect.cookies.set(UNLOCK_COOKIE, unlockToken(userId), cookieOptions);
    return redirect;
  }

  // Cada uso adia o bloqueio. Ações podem gravar este cookie (ex.: sair), então ficam de fora.
  if (!isAction) response.cookies.set(UNLOCK_COOKIE, unlockToken(userId), cookieOptions);
  return response;
}

export const config = {
  // Ficam de fora: /api/mcp e /.well-known, em que o Claude entra com o próprio token, /api/captura, /api/avisos e /api/calendario, que têm a própria chave, /api/novidades, que confere a sessão sem adiar o bloqueio, e a volta do Spotify e do YouTube, que conferem a sessão sozinhas.
  matcher: ["/((?!_next/|api/mcp$|api/captura$|api/avisos$|api/novidades$|api/calendario/|api/spotify/volta$|api/youtube/volta$|.well-known/|manifest.webmanifest|sw.js|offline.html|icons/|voz/).*)"],
};
