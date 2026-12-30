const KINDS = { track: "Música", album: "Álbum", playlist: "Playlist", artist: "Artista", episode: "Episódio", show: "Podcast", video: "Vídeo" } as const;
export type SongKind = keyof typeof KINDS;
/** De onde a música vem. `home` é o site ou app do serviço, que não abre dentro de outro app. */
export const SOURCES = {
  spotify: { label: "Spotify", of: "do Spotify", home: "https://open.spotify.com/", color: "#1ed760" },
  youtube: { label: "YouTube", of: "do YouTube", home: "https://www.youtube.com/", color: "#ff4e45" },
} as const;
export type Source = keyof typeof SOURCES;
/** Um vídeo do YouTube em uma lista. */
export type Clip = { id: string; title: string; note: string; cover?: string; time?: string };
export type Song = { id: string; title: string; source: Source; kind: SongKind; media_id: string; /** O vídeo do YouTube como estava na lista. */ clip?: Clip; /** Vídeos que tocam depois deste. */ queue?: Clip[]; /** Continua de onde parou, mesmo sendo curto. */ resume?: boolean };
type Media = Pick<Song, "source" | "kind" | "media_id">;

export const kindLabel = (s: Media) => `${KINDS[s.kind]} ${SOURCES[s.source].of}`;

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

export const embedUrl = (s: Media & Pick<Song, "queue">) =>
  s.source === "spotify" ? `https://open.spotify.com/embed/${s.kind}/${s.media_id}?theme=0`
    : s.kind === "playlist" ? `https://www.youtube.com/embed?listType=playlist&list=${s.media_id}&autoplay=1&playsinline=1` : `https://www.youtube.com/embed/${s.media_id}?autoplay=1&playsinline=1${s.queue?.length ? `&playlist=${s.queue.map((c) => c.id).join(",")}` : ""}`;

/** Endereço em que o dono pergunta o nome da música ou do vídeo. */
const OEMBED: Record<Source, string> = {
  spotify: "https://open.spotify.com/oembed?url=", youtube: "https://www.youtube.com/oembed?format=json&url=",
};
export const titleUrl = (s: Media) => OEMBED[s.source] + encodeURIComponent(songUrl(s));

/** Altura do tocador de cada serviço. O YouTube exige pelo menos 200 por 200. */
export const embedHeight = (s: Media) => (s.source === "youtube" ? 200 : 80);

export function clock(ms: number): string {
  const [hours, minutes, seconds] = [Math.floor(ms / 3_600_000), Math.floor(ms / 60_000) % 60, String(Math.floor(ms / 1000) % 60).padStart(2, "0")];
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

export type PlayRequest = { context_uri: string; offset?: { position: number } } | { uris: string[]; offset?: { position: number } };
export const playRequest = (s: Media): PlayRequest => {
  const uri = `spotify:${s.kind}:${s.media_id}`;
  return s.kind === "track" || s.kind === "episode" ? { uris: [uri] } : { context_uri: uri };
};
