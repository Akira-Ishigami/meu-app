const KINDS = { track: "Música", album: "Álbum", playlist: "Playlist", artist: "Artista", episode: "Episódio", show: "Podcast", video: "Vídeo" } as const;
export type SongKind = keyof typeof KINDS;
export type Song = { id: string; title: string; source: "spotify" | "youtube"; kind: SongKind; media_id: string };
type Media = Pick<Song, "source" | "kind" | "media_id">;

export const kindLabel = (s: Media) => `${KINDS[s.kind]} ${s.source === "youtube" ? "do YouTube" : "do Spotify"}`;

/** Aceita o link copiado do Spotify ou o endereço spotify:playlist:... */
function parseSpotify(text: string): Media | null {
  const match = text.match(/^(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?|spotify:)(track|album|playlist|artist|episode|show)[/:]([0-9A-Za-z]{10,40})(?:[/?#].*)?$/i);
  return match && { source: "spotify", kind: match[1].toLowerCase() as SongKind, media_id: match[2] };
}

/** Links de vídeo ou de playlist, do YouTube ou do YouTube Music. */
function parseYouTube(text: string): Media | null {
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  if (host !== "youtube.com" && host !== "youtu.be") return null;
  const [first, second] = url.pathname.slice(1).split("/");
  const list = url.searchParams.get("list");
  if (first === "playlist") return list && /^[\w-]{11,64}$/.test(list) ? { source: "youtube", kind: "playlist", media_id: list } : null;
  const id = host === "youtu.be" ? first : first === "watch" ? url.searchParams.get("v") : ["shorts", "live", "embed"].includes(first) ? second : null;
  return id && /^[\w-]{11}$/.test(id) ? { source: "youtube", kind: "video", media_id: id } : null;
}

export const parseLink = (text: string) => parseSpotify(text.trim()) ?? parseYouTube(text.trim());

export const songUrl = (s: Media) =>
  s.source === "spotify" ? `https://open.spotify.com/${s.kind}/${s.media_id}`
    : s.kind === "playlist" ? `https://www.youtube.com/playlist?list=${s.media_id}` : `https://www.youtube.com/watch?v=${s.media_id}`;

export const embedUrl = (s: Media) =>
  s.source === "spotify" ? `https://open.spotify.com/embed/${s.kind}/${s.media_id}?theme=0`
    : s.kind === "playlist" ? `https://www.youtube.com/embed?listType=playlist&list=${s.media_id}&autoplay=1&playsinline=1` : `https://www.youtube.com/embed/${s.media_id}?autoplay=1&playsinline=1`;

/** Endereço em que o dono pergunta o nome da música ou do vídeo. */
export const titleUrl = (s: Media) =>
  `${s.source === "spotify" ? "https://open.spotify.com/oembed?url=" : "https://www.youtube.com/oembed?format=json&url="}${encodeURIComponent(songUrl(s))}`;

export type PlayRequest = { context_uri: string } | { uris: string[]; offset?: { position: number } };
export const playRequest = (s: Media): PlayRequest => {
  const uri = `spotify:${s.kind}:${s.media_id}`;
  return s.kind === "track" || s.kind === "episode" ? { uris: [uri] } : { context_uri: uri };
};
