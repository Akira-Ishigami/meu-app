/** O pedaço usado da API do tocador: https://developers.google.com/youtube/iframe_api_reference */
export type YTPlayer = { getVideoUrl(): string; getPlaylist(): string[] | null; playVideoAt(index: number): void; nextVideo(): void; getPlayerState(): number; getCurrentTime(): number; getDuration(): number; seekTo(seconds: number, allowSeekAhead: boolean): void };
const PLAYING = 1;
const PAUSED = 2;
type Events = { onReady?: (e: { target: YTPlayer }) => void; onStateChange?: (e: { target: YTPlayer; data: number }) => void; onError?: (e: { target: YTPlayer; data: number }) => void };
type YTApi = { Player: new (frame: HTMLIFrameElement, options: { events: Events }) => unknown };
declare global {
  interface Window { YT?: Partial<YTApi>; onYouTubeIframeAPIReady?: () => void }
}

let api: Promise<YTApi> | undefined;
function loadApi(): Promise<YTApi> {
  return (api ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT as YTApi);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT as YTApi);
    const script = Object.assign(document.createElement("script"), { src: "https://www.youtube.com/iframe_api", async: true });
    script.onerror = () => { api = undefined; script.remove(); reject(new Error("O tocador do YouTube não carregou.")); };
    document.head.append(script);
  }));
}

/** Vídeo apagado, privado ou que o dono não deixa tocar fora do YouTube. */
const BLOCKED = [100, 101, 150];
export const videoIdOf = (url: string) => (URL.canParse(url) ? new URL(url).searchParams.get("v") : null);

/** Onde o vídeo está. Carregando ou no fim, não responde: ali o tempo pode ser do vídeo anterior. */
export function whereIs(player: YTPlayer): { id: string; position: number; length: number } | null {
  if (![PLAYING, PAUSED].includes(player.getPlayerState())) return null;
  const [id, position, length] = [videoIdOf(player.getVideoUrl()), Math.floor(player.getCurrentTime()), Math.round(player.getDuration())];
  return id && length ? { id, position, length } : null;
}

/** Acompanha a moldura que já está na página. Sem a API, o vídeo toca igual, só não se sabe qual da fila é. */
export function watchFrame(frame: HTMLIFrameElement, onReady: (player: YTPlayer) => void, onVideo: (id: string) => void, onPause: () => void): () => void {
  let gone = false;
  const tell = (player: YTPlayer) => { const id = gone ? null : videoIdOf(player.getVideoUrl()); if (id) onVideo(id); };
  loadApi().then(({ Player }) => {
    if (gone) return;
    new Player(frame, { events: {
      onReady: ({ target }) => { if (!gone) onReady(target); },
      onStateChange: ({ target, data }) => { tell(target); if (data === PAUSED && !gone) onPause(); },
      onError: ({ target, data }) => { if (!gone && BLOCKED.includes(data)) target.nextVideo(); },
    } });
  }).catch(() => {});
  return () => { gone = true; };
}
