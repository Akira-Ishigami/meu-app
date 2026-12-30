import type { Clip, Song } from "./music";

/** O que dá para ler da conta. `lista` e `canal` pedem um id, e `busca`, o texto. */
export const SHELVES = ["playlists", "curtidos", "inscricoes", "lista", "canal", "busca"] as const;
export type Shelf = (typeof SHELVES)[number];
export type YouTubeItem = Clip;
/** `lists` e `channels` só vêm na busca. */
export type YouTubePage = { items: YouTubeItem[]; next?: string; lists?: YouTubeItem[]; channels?: YouTubeItem[] };

/** Quantos vídeos o histórico mostra. */
export const MAX_SEEN = 100;

type Thumbs = Record<string, { url: string }> | undefined;
type Snippet = { title: string; channelTitle?: string; videoOwnerChannelTitle?: string; thumbnails?: Thumbs; resourceId?: { videoId?: string; channelId?: string } };
type Raw = { id: string; snippet: Snippet; contentDetails?: { itemCount?: number; duration?: string }; status?: { embeddable?: boolean } };
export type Found = { id: { videoId?: string; channelId?: string; playlistId?: string }; snippet: Snippet };

const cover = (t: Thumbs) => (t?.medium ?? t?.high ?? t?.default)?.url;
/** PT1H2M3S vira 1:02:03. */
export function duration(iso = ""): string {
  const [, d, h, m, s] = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/) ?? [];
  const hours = Number(d ?? 0) * 24 + Number(h ?? 0);
  if (!hours && !m && !s) return "";
  const two = (n?: string) => (n ?? "0").padStart(2, "0");
  return hours ? `${hours}:${two(m)}:${two(s)}` : `${m ?? 0}:${two(s)}`;
}

export const playlistRows = (items: Raw[] = []): YouTubeItem[] => items.map(({ id, snippet, contentDetails }) => {
  const n = contentDetails?.itemCount;
  return { id, title: snippet.title, note: n === undefined ? "" : `${n} ${n === 1 ? "vídeo" : "vídeos"}`, cover: n ? cover(snippet.thumbnails) : undefined };
});
export const videoRows = (items: Raw[] = []): YouTubeItem[] =>
  items.map(({ id, snippet, contentDetails }) => ({ id, title: snippet.title, note: snippet.channelTitle ?? "", time: duration(contentDetails?.duration), cover: cover(snippet.thumbnails) }));
export const channelRows = (items: Raw[] = []): YouTubeItem[] =>
  items.flatMap(({ snippet }) => (snippet.resourceId?.channelId ? [{ id: snippet.resourceId.channelId, title: snippet.title, note: "Canal", cover: cover(snippet.thumbnails) }] : []));
/** Vídeo apagado ou privado continua na lista, mas vem sem o dono e não toca. */
export const clipRows = (items: Raw[] = []): YouTubeItem[] =>
  items.flatMap(({ snippet: s }) => (s.resourceId?.videoId && s.videoOwnerChannelTitle ? [{ id: s.resourceId.videoId, title: s.title, note: s.videoOwnerChannelTitle, cover: cover(s.thumbnails) }] : []));

const ENTITY: Record<string, string> = { amp: "&", quot: '"', "#39": "'", lt: "<", gt: ">" };
/** A busca manda os nomes com código de página, como &amp;. */
const plain = (text: string) => text.replace(/&(amp|quot|#39|lt|gt);/g, (_, code) => ENTITY[code]);
/** A busca mistura tudo: separa por tipo. Dos vídeos só vem o id, porque nome e duração vêm de outra consulta. */
export function splitFound(items: Found[] = []) {
  const pick = (kind: "channelId" | "playlistId", note: (s: Snippet) => string): YouTubeItem[] =>
    items.flatMap(({ id, snippet }) => (id[kind] && !id.videoId ? [{ id: id[kind], title: plain(snippet.title), note: note(snippet), cover: cover(snippet.thumbnails) }] : []));
  return { videos: items.flatMap(({ id }) => id.videoId ?? []), channels: pick("channelId", () => "Canal"), lists: pick("playlistId", (s) => plain(s.channelTitle ?? "")) };
}

/** Toca o escolhido e segue pelos próximos. Vai a fila, e não a lista, porque o tocador não abre playlist privada. */
export const clipSong = (clips: YouTubeItem[], at: number): Song => ({
  id: `yt-${clips[at].id}`, title: clips[at].title, source: "youtube", kind: "video", media_id: clips[at].id, clip: clips[at], queue: clips.slice(at + 1, at + 51),
});
