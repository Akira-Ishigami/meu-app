"use client";

import { useSyncExternalStore } from "react";
import { playRequest, type PlayRequest, type Song } from "./music";
import { countPlay, type Station } from "./radio";

/** O que está tocando. Fica fora das telas, para a música não parar ao trocar de uma para outra. */
export type Track = {
  title: string; artist: string; cover?: string; paused: boolean;
  /** Em milissegundos. `at` é quando a posição foi lida: a tela conta o resto sozinha. */
  position?: number; duration?: number; at?: number; shuffle?: boolean; repeat?: Repeat;
};
/** 0 não repete, 1 repete a lista, 2 repete a música. */
export type Repeat = 0 | 1 | 2;
export type Device = { id: string; name: string };
type State = {
  /** Tocador do próprio Spotify ou YouTube, dentro de uma moldura. */
  embed: Song | null;
  /** Vídeo do YouTube que toca agora. A fila anda sozinha, e ele deixa de ser o primeiro. */
  playing: string;
  /** Conta conectada: o app mesmo comanda. */
  track: Track | null;
  /** Rádio ao vivo, tocada pelo próprio app. */
  radio: { station: Station; status: "abrindo" | "tocando" | "parada" } | null;
  /** Aparelho escolhido; vazio é este app. */
  device: string;
  error: string;
  busy: boolean;
  volume: number;
};
const EMPTY: State = { embed: null, playing: "", track: null, radio: null, device: "", error: "", busy: false, volume: 0.8 };
let state = EMPTY;
const listeners = new Set<() => void>();
const set = (change: Partial<State>) => {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
export const usePlayer = () => useSyncExternalStore(subscribe, () => state, () => EMPTY);

// ---- Rádio ao vivo ----

let audio: HTMLAudioElement | undefined;
const radioStatus = (status: NonNullable<State["radio"]>["status"]) => { if (state.radio) set({ radio: { ...state.radio, status } }); };
function radioFailed() {
  if (!state.radio || state.radio.status === "parada") return;
  radioStatus("parada");
  set({ error: navigator.onLine ? "Esta rádio não respondeu. Tente de novo ou escolha outra." : "Sem internet para ouvir rádio." });
}
function getAudio() {
  if (audio) return audio;
  audio = new Audio();
  audio.addEventListener("playing", () => radioStatus("tocando"));
  audio.addEventListener("waiting", () => radioStatus("abrindo"));
  audio.addEventListener("pause", () => { if (state.radio?.status === "tocando") radioStatus("parada"); });
  audio.addEventListener("error", radioFailed);
  return audio;
}

/** Chamar direto do toque: o iPhone só solta o som ali. Ao retomar, volta para o que está no ar agora. */
export function playRadio(station: Station) {
  pauseSpotify();
  const player = getAudio();
  set({ embed: null, track: null, error: "", radio: { station, status: "abrindo" } });
  player.src = station.url;
  player.play().catch((e: Error) => { if (e.name !== "AbortError") radioFailed(); });
  countPlay(station.id);
  if ("mediaSession" in navigator) {
    // Nome e botões na tela bloqueada.
    navigator.mediaSession.metadata = new MediaMetadata({ title: station.name, artist: station.place, album: "Rádio ao vivo", artwork: [{ src: "/icons/app-512.png", sizes: "512x512", type: "image/png" }] });
    navigator.mediaSession.setActionHandler("play", () => { if (state.radio) playRadio(state.radio.station); });
    navigator.mediaSession.setActionHandler("pause", pauseRadio);
  }
}
export function pauseRadio() {
  if (!state.radio) return;
  radioStatus("parada");
  audio?.pause();
}
/** Para e solta a conexão, para não gastar internet. */
function stopRadio() {
  if (!state.radio) return;
  set({ radio: null });
  audio?.pause();
  audio?.removeAttribute("src");
  audio?.load();
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.setActionHandler("play", null);
    navigator.mediaSession.setActionHandler("pause", null);
  }
}

// ---- API do Spotify ----

let access: { token: string; expires: number } | undefined;
let asking: Promise<string> | undefined;
async function token(fresh = false): Promise<string> {
  if (!fresh && access && access.expires > Date.now() + 60_000) return access.token;
  // Pedidos ao mesmo tempo usam a mesma renovação.
  return (asking ??= (async () => {
    const response = await fetch(`/api/spotify/token${fresh ? "?novo=1" : ""}`, { method: "POST", headers: { "x-meu-dia": "1" } });
    if (response.status === 409) throw new Error("A conexão com o Spotify venceu. Abra a tela Música para conectar de novo.");
    if (!response.ok || response.redirected) throw new Error("O Spotify não respondeu. Tente de novo.");
    access = await response.json();
    return access!.token;
  })().finally(() => { asking = undefined; }));
}

export async function spotify<T>(path: string, method = "GET", body?: unknown): Promise<T | null> {
  const send = async (fresh: boolean) => fetch(`https://api.spotify.com/v1${path}`, {
    method, headers: { Authorization: `Bearer ${await token(fresh)}`, ...(body !== undefined && { "Content-Type": "application/json" }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  let response = await send(false);
  if (response.status === 401) response = await send(true);
  if (response.status === 403) throw new Error("O Spotify não autorizou. Tocar por aqui exige a assinatura Premium.");
  if (response.status === 404) throw new Error("Aparelho não encontrado. Abra o Spotify nele e escolha de novo.");
  if (response.status === 429) throw new Error("Muitos pedidos ao Spotify. Espere um pouco e tente de novo.");
  if (!response.ok) throw new Error("O Spotify não respondeu. Tente de novo.");
  const text = await response.text();
  try { return text ? (JSON.parse(text) as T) : null; } catch { return null; }
}

// ---- Tocador dentro do app (Web Playback SDK) ----

type SdkTrack = { name: string; artists: { name: string }[]; album: { images: { url: string }[] } };
type SdkState = { paused: boolean; position: number; duration: number; shuffle: boolean; repeat_mode: Repeat; track_window: { current_track: SdkTrack | null } } | null;
type SdkPlayer = {
  connect(): Promise<boolean>; disconnect(): void; activateElement(): Promise<void>;
  pause(): Promise<void>; togglePlay(): Promise<void>; nextTrack(): Promise<void>; previousTrack(): Promise<void>;
  seek(ms: number): Promise<void>; setVolume(volume: number): Promise<void>;
  addListener(event: string, run: (data: never) => void): void;
};
declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: { Player: new (options: { name: string; getOAuthToken: (give: (token: string) => void) => void; volume?: number }) => SdkPlayer };
  }
}

let sdk: SdkPlayer | undefined;
let here: string | undefined;
let sdkError = "";
let starting: Promise<void> | undefined;

/** Carrega o tocador ao abrir a tela Música, para o toque em uma música já poder soltar o som. */
export function prepare(): Promise<void> {
  return (starting ??= new Promise((resolve) => {
    const giveUp = setTimeout(() => { sdkError ||= "O tocador não abriu neste navegador. Escolha outro aparelho."; resolve(); }, 12_000);
    const finish = (error = "") => { clearTimeout(giveUp); sdkError = error; resolve(); };
    window.onSpotifyWebPlaybackSDKReady = () => {
      sdk = new window.Spotify!.Player({ name: "Meu Dia", volume: 0.8, getOAuthToken: (give) => void token().then(give).catch((e: Error) => set({ error: e.message })) });
      sdk.addListener("ready", ({ device_id }: { device_id: string }) => { here = device_id; finish(); });
      sdk.addListener("not_ready", () => { here = undefined; });
      sdk.addListener("initialization_error", () => finish("Este navegador não toca Spotify por dentro. Escolha outro aparelho."));
      sdk.addListener("authentication_error", () => finish("O Spotify recusou a conexão. Desconecte e conecte de novo."));
      sdk.addListener("account_error", () => finish("Tocar por aqui exige a assinatura Premium do Spotify."));
      sdk.addListener("autoplay_failed", () => set({ error: "Toque no play para soltar o som." }));
      sdk.addListener("player_state_changed", (s: SdkState) => {
        const track = s?.track_window.current_track;
        if (state.device || !state.track || !track) return;
        set({ track: { title: track.name, artist: track.artists.map((a) => a.name).join(", "), cover: track.album.images[0]?.url, paused: s!.paused,
          position: s!.position, duration: s!.duration, at: Date.now(), shuffle: s!.shuffle, repeat: s!.repeat_mode } });
      });
      void sdk.connect().then((ok) => { if (!ok) finish("O tocador não conectou. Escolha outro aparelho."); });
    };
    const script = document.createElement("script");
    script.src = "https://sdk.scdn.co/spotify-player.js";
    script.onerror = () => finish("Sem conexão com o tocador do Spotify.");
    document.head.append(script);
  }));
}

export async function listDevices(): Promise<Device[]> {
  const data = await spotify<{ devices: { id: string | null; name: string; is_restricted: boolean }[] }>("/me/player/devices");
  return (data?.devices ?? []).flatMap((d) => (d.id && d.id !== here && !d.is_restricted ? [{ id: d.id, name: d.name }] : []));
}

const target = () => {
  const id = state.device || here;
  if (!id) throw new Error(sdkError || "O tocador ainda está abrindo. Tente de novo em instantes.");
  return `device_id=${encodeURIComponent(id)}`;
};

async function attempt(work: () => Promise<unknown>) {
  set({ error: "", busy: true });
  try { await work(); } catch (e) { set({ error: e instanceof TypeError ? "Sem internet para falar com o Spotify." : (e as Error).message }); } finally { set({ busy: false }); }
}

/** Chamar direto do toque: no iPhone, o som só sai se for liberado ali. */
export function playSpotify(request: PlayRequest, first: Pick<Track, "title" | "artist" | "cover">, shuffle?: boolean) {
  stopRadio();
  if (!state.device) void sdk?.activateElement().catch(() => {});
  void attempt(async () => {
    if (!state.device) await prepare();
    await spotify(`/me/player/play?${target()}`, "PUT", request);
    set({ embed: null, track: { ...first, paused: false } });
    if (shuffle !== undefined) await spotify(`/me/player/shuffle?state=${shuffle}&${target()}`, "PUT").catch(() => {});
    if (state.device) setTimeout(() => void refreshTrack(), 900);
  });
}

const REPEAT = ["off", "context", "track"] as const;
type Playback = { is_playing: boolean; progress_ms?: number; shuffle_state?: boolean; repeat_state?: "off" | "context" | "track"; item: { name: string; duration_ms?: number; artists?: { name: string }[]; show?: { name: string }; album?: { images: { url: string }[] } } | null };
/** Em outro aparelho não há aviso de troca de música: pergunta de tempos em tempos. */
export async function refreshTrack() {
  if (!state.track || !state.device) return;
  const now = await spotify<Playback>("/me/player").catch(() => null);
  if (!now?.item || !state.track) return;
  const { item } = now;
  set({ track: { title: item.name, artist: item.artists?.map((a) => a.name).join(", ") ?? item.show?.name ?? "", cover: item.album?.images[0]?.url, paused: !now.is_playing,
    position: now.progress_ms, duration: item.duration_ms, at: Date.now(), shuffle: now.shuffle_state, repeat: REPEAT.indexOf(now.repeat_state ?? "off") as Repeat } });
}

export function command(name: "toggle" | "next" | "previous") {
  const { track, device } = state;
  if (!track) return;
  void attempt(async () => {
    if (!device && sdk) {
      if (name === "toggle") { void sdk.activateElement().catch(() => {}); return sdk.togglePlay(); }
      return name === "next" ? sdk.nextTrack() : sdk.previousTrack();
    }
    if (name === "toggle") await spotify(`/me/player/${track.paused ? "play" : "pause"}?${target()}`, "PUT");
    else await spotify(`/me/player/${name}?${target()}`, "POST");
    if (name === "toggle") set({ track: { ...track, position: positionOf(track), at: Date.now(), paused: !track.paused } });
    setTimeout(() => void refreshTrack(), 900);
  });
}

/** Onde a música está agora. */
export const positionOf = (t: Track, now = Date.now()) => Math.min(t.duration ?? 0, (t.position ?? 0) + (t.paused || !t.at ? 0 : now - t.at));

/** Muda na tela na hora; se o Spotify recusar, volta ao que era. */
function tweak(change: Partial<Track>, work: () => Promise<unknown>) {
  const before = state.track;
  if (!before) return;
  set({ track: { ...before, ...change } });
  void attempt(async () => {
    try { await work(); } catch (e) { if (state.track) set({ track: { ...state.track, position: before.position, at: before.at, shuffle: before.shuffle, repeat: before.repeat } }); throw e; }
  });
}
export const seek = (ms: number) =>
  tweak({ position: ms, at: Date.now() }, async () => (!state.device && sdk ? sdk.seek(ms) : spotify(`/me/player/seek?position_ms=${Math.round(ms)}&${target()}`, "PUT")));
export function toggleShuffle() {
  const shuffle = !state.track?.shuffle;
  tweak({ shuffle }, async () => spotify(`/me/player/shuffle?state=${shuffle}&${target()}`, "PUT"));
}
export function cycleRepeat() {
  const repeat = (((state.track?.repeat ?? 0) + 1) % 3) as Repeat;
  tweak({ repeat }, async () => spotify(`/me/player/repeat?state=${REPEAT[repeat]}&${target()}`, "PUT"));
}
/** Só no computador: no iPhone, o volume é o dos botões. */
export function setVolume(volume: number) {
  set({ volume });
  if (!state.device) void sdk?.setVolume(volume).catch(() => {});
}

/** Troca o aparelho; se já toca, a música vai junto. */
export function chooseDevice(id: string) {
  const moving = state.track !== null && !state.track.paused;
  if (!id) void sdk?.activateElement().catch(() => {});
  set({ device: id });
  if (moving) void attempt(async () => { await spotify("/me/player", "PUT", { device_ids: [id || here], play: true }); });
}

export const clearError = () => set({ error: "" });

export function playSong(song: Song, connected: boolean) {
  if (song.source === "spotify" && connected) return playSpotify(playRequest(song), { title: song.title, artist: "" });
  pauseSpotify();
  stopRadio();
  set({ embed: song, playing: song.media_id, track: null, error: "" });
}
export const setPlaying = (id: string) => { if (state.embed && state.playing !== id) set({ playing: id }); };

function pauseSpotify() {
  if (!state.track || state.track.paused) return;
  if (!state.device && sdk) void sdk.pause().catch(() => {});
  else void spotify(`/me/player/pause?${target()}`, "PUT").catch(() => {});
}

export function closePlayer() {
  pauseSpotify();
  stopRadio();
  set({ embed: null, track: null });
}

/** O despertador precisa ser ouvido. */
export function hushMusic() {
  if (state.radio) pauseRadio();
  else if (state.embed) set({ embed: null });
  else if (state.track && !state.track.paused) { pauseSpotify(); set({ track: { ...state.track, position: positionOf(state.track), at: Date.now(), paused: true } }); }
}
