"use client";

import { useSyncExternalStore } from "react";
import { playRequest, type PlayRequest, type Song } from "./music";

/** O que está tocando. Fica fora das telas, para a música não parar ao trocar de uma para outra. */
export type Track = { title: string; artist: string; cover?: string; paused: boolean };
export type Device = { id: string; name: string };
type State = {
  /** Tocador do próprio Spotify ou YouTube, dentro de uma moldura. */
  embed: Song | null;
  /** Conta conectada: o app mesmo comanda. */
  track: Track | null;
  /** Aparelho escolhido; vazio é este app. */
  device: string;
  error: string;
  busy: boolean;
};
const EMPTY: State = { embed: null, track: null, device: "", error: "", busy: false };
let state = EMPTY;
const listeners = new Set<() => void>();
const set = (change: Partial<State>) => {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
export const usePlayer = () => useSyncExternalStore(subscribe, () => state, () => EMPTY);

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
type SdkState = { paused: boolean; track_window: { current_track: SdkTrack | null } } | null;
type SdkPlayer = {
  connect(): Promise<boolean>; disconnect(): void; activateElement(): Promise<void>;
  pause(): Promise<void>; togglePlay(): Promise<void>; nextTrack(): Promise<void>; previousTrack(): Promise<void>;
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
        set({ track: { title: track.name, artist: track.artists.map((a) => a.name).join(", "), cover: track.album.images[0]?.url, paused: s!.paused } });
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
export function playSpotify(request: PlayRequest, first: Omit<Track, "paused">) {
  if (!state.device) void sdk?.activateElement().catch(() => {});
  void attempt(async () => {
    if (!state.device) await prepare();
    await spotify(`/me/player/play?${target()}`, "PUT", request);
    set({ embed: null, track: { ...first, paused: false } });
    if (state.device) setTimeout(() => void refreshTrack(), 900);
  });
}

type Playback = { is_playing: boolean; item: { name: string; artists?: { name: string }[]; show?: { name: string }; album?: { images: { url: string }[] } } | null };
/** Em outro aparelho não há aviso de troca de música: pergunta de tempos em tempos. */
export async function refreshTrack() {
  if (!state.track || !state.device) return;
  const now = await spotify<Playback>("/me/player").catch(() => null);
  if (!now?.item || !state.track) return;
  const { item } = now;
  set({ track: { title: item.name, artist: item.artists?.map((a) => a.name).join(", ") ?? item.show?.name ?? "", cover: item.album?.images[0]?.url, paused: !now.is_playing } });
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
    if (name === "toggle") set({ track: { ...track, paused: !track.paused } });
    setTimeout(() => void refreshTrack(), 900);
  });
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
  set({ embed: song, track: null, error: "" });
}

function pauseSpotify() {
  if (!state.track || state.track.paused) return;
  if (!state.device && sdk) void sdk.pause().catch(() => {});
  else void spotify(`/me/player/pause?${target()}`, "PUT").catch(() => {});
}

export function closePlayer() {
  pauseSpotify();
  set({ embed: null, track: null });
}

/** O despertador precisa ser ouvido. */
export function hushMusic() {
  if (state.embed) set({ embed: null });
  else if (state.track && !state.track.paused) { pauseSpotify(); set({ track: { ...state.track, paused: true } }); }
}
