import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verify } from "@/lib/lock";
import { publicUrl } from "@/lib/public-url";
import { CALLBACK, connect, SPOTIFY_COOKIE, spotifyStatus } from "@/lib/spotify-account";
import { getSession } from "@/lib/supabase/server";

/** Volta do Spotify com o código de autorização. Fica fora do proxy porque pode chegar por 127.0.0.1, sem a sessão. */
export async function GET(request: Request) {
  const origin = publicUrl(request);
  const { searchParams } = new URL(request.url);
  const store = await cookies();
  const saved = store.get(SPOTIFY_COOKIE)?.value;
  // O app abre em localhost, e a sessão está lá: passa a resposta adiante uma vez.
  if (!saved && origin.startsWith("http://127.0.0.1:")) return NextResponse.redirect(`${origin.replace("127.0.0.1", "localhost")}${CALLBACK}?${searchParams}`);

  const back = (result: string) => {
    const response = NextResponse.redirect(`${origin}/musica?spotify=${result}`);
    response.cookies.delete(SPOTIFY_COOKIE);
    return response;
  };
  const [state, verifier] = verify("spotify", saved)?.split("~") ?? [];
  if (!verifier || searchParams.get("state") !== state) return back("falhou");
  const code = searchParams.get("code");
  if (!code) return back("negou");
  const session = await getSession();
  if (!session) return NextResponse.redirect(`${origin}/login`);
  try {
    const { clientId } = await spotifyStatus(session.supabase);
    return back(clientId && (await connect(session.supabase, clientId, origin, code, verifier)) ? "ok" : "falhou");
  } catch (error) {
    console.error("[spotify]", error);
    return back("falhou");
  }
}
