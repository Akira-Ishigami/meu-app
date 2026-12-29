const KINDS = { track: "Música", album: "Álbum", playlist: "Playlist", artist: "Artista", episode: "Episódio", show: "Podcast", video: "Vídeo" } as const;
export type SongKind = keyof typeof KINDS;
/** De onde a música vem. `home` é o site ou app do serviço, que não abre dentro de outro app. */
export const SOURCES = {
  spotify: { label: "Spotify", of: "do Spotify", home: "https://open.spotify.com/", color: "#1ed760" },
  youtube: { label: "YouTube Music", of: "do YouTube", home: "https://music.youtube.com/", color: "#ff4e45" },
  deezer: { label: "Deezer", of: "do Deezer", home: "https://www.deezer.com/", color: "#a238ff" },
  apple: { label: "Apple Music", of: "do Apple Music", home: "https://music.apple.com/br/", color: "#fa586a" },
  tidal: { label: "Tidal", of: "do Tidal", home: "https://tidal.com/", color: "#f2f1ec" },
} as const;
export type Source = keyof typeof SOURCES;
export type Song = { id: string; title: string; source: Source; kind: SongKind; media_id: string };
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

/** Deezer, Apple Music e Tidal: o endereço diz o tipo e o código. */
function parseOther(text: string): Media | null {
  if (!URL.canParse(text)) return null;
  const { protocol, hostname, pathname, searchParams } = new URL(text);
  if (!/^https?:$/.test(protocol)) return null;
  const host = hostname.replace(/^(www|listen)\./, "");
  if (host === "deezer.com") {
    const [, kind, id] = pathname.match(/^\/(?:[a-z]{2}\/)?(track|album|playlist)\/(\d{1,20})\/?$/) ?? [];
    return id ? { source: "deezer", kind: kind as SongKind, media_id: id } : null;
  }
  if (host === "tidal.com") {
    const [, kind, id] = pathname.match(/^\/(?:browse\/)?(track|album|playlist|video)\/(\d{1,20}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/u)?\/?$/) ?? [];
    return id ? { source: "tidal", kind: kind as SongKind, media_id: id } : null;
  }
  if (host === "music.apple.com") {
    const [, country, kind, id] = pathname.match(/^\/([a-z]{2})\/(song|album|playlist)\/(?:[^/]+\/)?(\d{1,20}|pl\.[\w-]{5,80})\/?$/) ?? [];
    if (!id || (kind === "playlist") !== id.startsWith("pl.")) return null;
    // Música dentro de um álbum: o código dela vem em "i".
    const inside = kind === "album" ? searchParams.get("i") : null;
    if (inside) return /^\d{1,20}$/.test(inside) ? { source: "apple", kind: "track", media_id: `${country}.${inside}` } : null;
    return { source: "apple", kind: kind === "song" ? "track" : (kind as SongKind), media_id: `${country}.${id}` };
  }
  return null;
}

export const parseLink = (text: string) => parseSpotify(text.trim()) ?? parseYouTube(text.trim()) ?? parseOther(text.trim());
/** O app do Deezer copia um link curto, que só o servidor consegue abrir. */
export const isShortLink = (text: string) => /^https:\/\/(link\.deezer\.com|deezer\.page\.link)\/[\w/-]{3,80}(\?.*)?$/.test(text.trim());

const applePath = (s: Media) => `${s.media_id.slice(0, 2)}/${s.kind === "track" ? "song" : s.kind}/${s.media_id.slice(3)}`;

export const songUrl = (s: Media) =>
  s.source === "deezer" ? `https://www.deezer.com/${s.kind}/${s.media_id}`
    : s.source === "apple" ? `https://music.apple.com/${applePath(s)}`
    : s.source === "tidal" ? `https://tidal.com/browse/${s.kind}/${s.media_id}` :
  s.source === "spotify" ? `https://open.spotify.com/${s.kind}/${s.media_id}`
    : s.kind === "playlist" ? `https://www.youtube.com/playlist?list=${s.media_id}` : `https://www.youtube.com/watch?v=${s.media_id}`;

export const embedUrl = (s: Media) =>
  s.source === "deezer" ? `https://widget.deezer.com/widget/dark/${s.kind}/${s.media_id}?autoplay=true&tracklist=false`
    : s.source === "apple" ? `https://embed.music.apple.com/${applePath(s)}?theme=dark`
    : s.source === "tidal" ? `https://embed.tidal.com/${s.kind}s/${s.media_id}` :
  s.source === "spotify" ? `https://open.spotify.com/embed/${s.kind}/${s.media_id}?theme=0`
    : s.kind === "playlist" ? `https://www.youtube.com/embed?listType=playlist&list=${s.media_id}&autoplay=1&playsinline=1` : `https://www.youtube.com/embed/${s.media_id}?autoplay=1&playsinline=1`;

/** Endereço em que o dono pergunta o nome da música ou do vídeo. */
const OEMBED: Record<Source, string> = {
  spotify: "https://open.spotify.com/oembed?url=", youtube: "https://www.youtube.com/oembed?format=json&url=", deezer: "https://api.deezer.com/oembed?format=json&url=",
  apple: "https://music.apple.com/api/oembed?url=", tidal: "https://oembed.tidal.com/?url=",
};
export const titleUrl = (s: Media) => OEMBED[s.source] + encodeURIComponent(songUrl(s));

/** Altura do tocador de cada serviço. O YouTube exige pelo menos 200 por 200. */
export const embedHeight = (s: Media) => (s.source === "youtube" ? 200 : s.source === "spotify" ? 80 : s.source === "deezer" ? 150 : s.source === "apple" ? 175 : 120);

export const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export type PlayRequest = { context_uri: string; offset?: { position: number } } | { uris: string[]; offset?: { position: number } };
export const playRequest = (s: Media): PlayRequest => {
  const uri = `spotify:${s.kind}:${s.media_id}`;
  return s.kind === "track" || s.kind === "episode" ? { uris: [uri] } : { context_uri: uri };
};
