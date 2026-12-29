import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { cookieOptions, sign } from "@/lib/lock";
import { publicUrl } from "@/lib/public-url";
import { requireUser } from "@/lib/supabase/server";
import { YOUTUBE_COOKIE, youtubeLoginUrl, youtubeStatus } from "@/lib/youtube-account";

/** Leva para a tela do Google em que a pessoa autoriza o app a ler o YouTube. */
export async function GET(request: Request) {
  const origin = publicUrl(request);
  const { clientId } = await youtubeStatus(await requireUser());
  if (!clientId) return NextResponse.redirect(`${origin}/musica`);
  const state = randomBytes(24).toString("base64url");
  const response = NextResponse.redirect(youtubeLoginUrl(clientId, origin, state));
  response.cookies.set(YOUTUBE_COOKIE, sign("youtube", state, 600), { ...cookieOptions, maxAge: 600 });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
