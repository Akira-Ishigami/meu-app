import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { cookieOptions, sign } from "@/lib/lock";
import { publicUrl } from "@/lib/public-url";
import { authorizeUrl, SPOTIFY_COOKIE, spotifyStatus } from "@/lib/spotify-account";
import { requireUser } from "@/lib/supabase/server";

/** Leva para a tela do Spotify em que a pessoa autoriza o app. */
export async function GET(request: Request) {
  const origin = publicUrl(request);
  const { clientId } = await spotifyStatus(await requireUser());
  if (!clientId) return NextResponse.redirect(`${origin}/musica`);
  const [state, verifier] = [randomBytes(24).toString("base64url"), randomBytes(48).toString("base64url")];
  const response = NextResponse.redirect(authorizeUrl(clientId, origin, state, createHash("sha256").update(verifier).digest("base64url")));
  response.cookies.set(SPOTIFY_COOKIE, sign("spotify", `${state}~${verifier}`, 600), { ...cookieOptions, maxAge: 600 });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
