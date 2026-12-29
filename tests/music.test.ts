import { expect, it } from "vitest";
import { clock, embedUrl, parseLink, playRequest, songUrl } from "@/lib/music";
import { seal, unseal } from "@/lib/secret-box";
import { authorizeUrl, needsLogin, redirectUri } from "@/lib/spotify-account";

const id = "37i9dQZF1DXcBWIGoYBM5M";
const video = "M7lc1UVf-VE";

it("entende links do Spotify e do YouTube e recusa outros", () => {
  const spotify = (kind: string) => ({ source: "spotify", kind, media_id: id });
  expect(parseLink(`https://open.spotify.com/playlist/${id}?si=abc`)).toEqual(spotify("playlist"));
  expect(parseLink(` https://open.spotify.com/intl-pt/track/${id} `)).toEqual(spotify("track"));
  expect(parseLink(`spotify:album:${id}`)).toEqual(spotify("album"));
  for (const link of [`https://youtu.be/${video}?si=x`, `https://www.youtube.com/watch?v=${video}&list=RDabcdefghijk`, `https://m.youtube.com/shorts/${video}`, `https://music.youtube.com/watch?v=${video}`])
    expect(parseLink(link)).toEqual({ source: "youtube", kind: "video", media_id: video });
  expect(parseLink("https://www.youtube.com/playlist?list=PLC77007E23FF423C6")).toEqual({ source: "youtube", kind: "playlist", media_id: "PLC77007E23FF423C6" });
  for (const bad of [`https://open.spotify.com.evil.com/track/${id}`, `https://youtube.com.evil.com/watch?v=${video}`, "https://youtube.com/@canal", `javascript:alert("${video}")`, "https://open.spotify.com/user/x", ""]) expect(parseLink(bad)).toBeNull();
});

it("monta os endereços para tocar", () => {
  const playlist = parseLink("https://www.youtube.com/playlist?list=PLC77007E23FF423C6")!;
  expect(embedUrl(playlist)).toContain("listType=playlist&list=PLC77007E23FF423C6");
  expect(parseLink(songUrl(playlist))).toEqual(playlist);
  expect(playRequest(parseLink(`spotify:track:${id}`)!)).toEqual({ uris: [`spotify:track:${id}`] });
  expect(playRequest(parseLink(`spotify:playlist:${id}`)!)).toEqual({ context_uri: `spotify:playlist:${id}` });
});

it("volta do Spotify por 127.0.0.1 no computador e pelo próprio endereço publicado", () => {
  expect(redirectUri("http://localhost:3210")).toBe("http://127.0.0.1:3210/api/spotify/volta");
  expect(redirectUri("https://meu-dia.vercel.app")).toBe("https://meu-dia.vercel.app/api/spotify/volta");
  const url = new URL(authorizeUrl("a".repeat(32), "http://localhost:3210", "s", "c"));
  expect(url.host + url.pathname).toBe("accounts.spotify.com/authorize");
  expect(url.searchParams.get("code_challenge_method")).toBe("S256");
});

it("pede a autorização de novo perto dos 180 dias ou se ela caiu", () => {
  const now = Date.parse("2026-12-28T12:00:00Z");
  const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();
  expect(needsLogin(null, false, now)).toBe(false);
  expect(needsLogin(ago(100), true, now)).toBe(false);
  expect(needsLogin(ago(171), true, now)).toBe(true);
  expect(needsLogin(ago(20), false, now)).toBe(true);
});

it("cifra os acessos e percebe alteração", () => {
  process.env.LOCK_SECRET = "x".repeat(40);
  const sealed = seal("spotify", "segredo");
  expect(sealed).not.toContain("segredo");
  expect(unseal("spotify", sealed)).toBe("segredo");
  expect(unseal("outro", sealed)).toBeNull();
  expect(unseal("spotify", `${sealed.slice(0, -2)}AA`)).toBeNull();
  process.env.LOCK_SECRET = "y".repeat(40);
  expect(unseal("spotify", sealed)).toBeNull();
});

it("recusa serviços que o app não usa", () => {
  for (const link of ["https://www.deezer.com/track/3135556", "https://music.apple.com/br/album/x/1440857781", "https://tidal.com/browse/track/77646169"]) expect(parseLink(link)).toBeNull();
});

it("mostra o tempo da música", () => {
  expect([0, 9_999, 390_000].map(clock)).toEqual(["0:00", "0:09", "6:30"]);
});
