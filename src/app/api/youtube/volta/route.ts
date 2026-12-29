import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verify } from "@/lib/lock";
import { publicUrl } from "@/lib/public-url";
import { getSession } from "@/lib/supabase/server";
import { connectYouTube, YOUTUBE_COOKIE } from "@/lib/youtube-account";

/** Volta do Google com o código de autorização. Fica fora do proxy, como a do Spotify, e confere a sessão sozinha. */
export async function GET(request: Request) {
  const origin = publicUrl(request);
  const { searchParams } = new URL(request.url);
  const back = (result: string) => {
    const response = NextResponse.redirect(`${origin}/musica?youtube=${result}`);
    response.cookies.delete(YOUTUBE_COOKIE);
    return response;
  };
  const state = verify("youtube", (await cookies()).get(YOUTUBE_COOKIE)?.value);
  if (!state || searchParams.get("state") !== state) return back("falhou");
  const code = searchParams.get("code");
  if (!code) return back("negou");
  const session = await getSession();
  if (!session) return NextResponse.redirect(`${origin}/login`);
  try {
    return back((await connectYouTube(session.supabase, origin, code)) ? "ok" : "falhou");
  } catch (error) {
    console.error("[youtube]", error);
    return back("falhou");
  }
}
