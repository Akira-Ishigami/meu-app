import type { SupabaseClient } from "@supabase/supabase-js";
import { seal, unseal } from "./secret-box";
import { unwrap } from "./supabase/unwrap";
import { channelRows, clipRows, playlistRows, splitFound, videoRows, type Shelf, type YouTubePage } from "./youtube";

export const YOUTUBE_COOKIE = "md_youtube";
export const YOUTUBE_CALLBACK = "/api/youtube/volta";
/** Só leitura: o app não consegue publicar, curtir nem apagar nada na conta. */
const SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
export const YOUTUBE_BOX = "youtube";
const EMPTY = { refresh_token: null, access_token: null, expires_at: null };

export const isClientId = (text: string) => /^\d+-[0-9a-z]+\.apps\.googleusercontent\.com$/.test(text);
export const isClientSecret = (text: string) => /^[\w-]{20,100}$/.test(text);

/** O Google só manda o código de renovação com access_type=offline, e só repete com prompt=consent. */
export const youtubeLoginUrl = (clientId: string, origin: string, state: string) =>
  `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: clientId, response_type: "code", redirect_uri: origin + YOUTUBE_CALLBACK, scope: SCOPE, access_type: "offline", prompt: "consent", state,
  })}`;

type Account = { client_id: string; client_secret: string; refresh_token: string | null; access_token: string | null; expires_at: string | null; connected_at: string | null };
const load = async (supabase: SupabaseClient) =>
  unwrap(await supabase.from("youtube_accounts").select("client_id, client_secret, refresh_token, access_token, expires_at, connected_at").maybeSingle<Account>());

export async function youtubeStatus(supabase: SupabaseClient): Promise<{ clientId: string; connected: boolean; ended: boolean }> {
  const row = await load(supabase);
  const connected = unseal(YOUTUBE_BOX, row?.refresh_token ?? null) !== null;
  return { clientId: row?.client_id ?? "", connected, ended: !connected && Boolean(row?.connected_at) };
}

type Tokens = { access_token: string; expires_in: number; refresh_token?: string; scope?: string };
async function ask(row: Account, body: Record<string, string>): Promise<Tokens | "recusado"> {
  const secret = unseal(YOUTUBE_BOX, row.client_secret);
  if (!secret) return "recusado";
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", body: new URLSearchParams({ ...body, client_id: row.client_id, client_secret: secret }), signal: AbortSignal.timeout(8000),
  });
  if (response.ok) return response.json();
  const { error } = await response.json().catch(() => ({ error: "" }));
  if (error === "invalid_grant") return "recusado";
  throw new Error(`Google respondeu ${response.status} ${error}`);
}

const pack = (t: Tokens) => ({
  access_token: seal(YOUTUBE_BOX, t.access_token), expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
  ...(t.refresh_token && { refresh_token: seal(YOUTUBE_BOX, t.refresh_token) }),
});

/** Troca o código da volta pelos acessos. */
export async function connectYouTube(supabase: SupabaseClient, origin: string, code: string): Promise<boolean> {
  const row = await load(supabase);
  if (!row) return false;
  const tokens = await ask(row, { grant_type: "authorization_code", code, redirect_uri: origin + YOUTUBE_CALLBACK });
  // Na tela do Google dá para continuar sem marcar a permissão.
  if (tokens === "recusado" || !tokens.refresh_token || !tokens.scope?.split(" ").includes(SCOPE)) return false;
  unwrap(await supabase.from("youtube_accounts").update({ ...pack(tokens), connected_at: new Date().toISOString() }).eq("client_id", row.client_id));
  return true;
}

async function accessToken(supabase: SupabaseClient, fresh: boolean): Promise<string | null> {
  const row = await load(supabase);
  const refresh = unseal(YOUTUBE_BOX, row?.refresh_token ?? null);
  if (!row || !refresh) return null;
  const current = unseal(YOUTUBE_BOX, row.access_token);
  if (!fresh && current && Date.parse(row.expires_at ?? "") > Date.now() + 60_000) return current;
  const tokens = await ask(row, { grant_type: "refresh_token", refresh_token: refresh });
  unwrap(await supabase.from("youtube_accounts").update(tokens === "recusado" ? EMPTY : pack(tokens)).eq("refresh_token", row.refresh_token!));
  return tokens === "recusado" ? null : tokens.access_token;
}

/** Apaga o acesso daqui e avisa o Google, que cancela a permissão. */
export async function disconnectAccount(supabase: SupabaseClient) {
  const token = unseal(YOUTUBE_BOX, (await load(supabase))?.refresh_token ?? null);
  const result = await supabase.from("youtube_accounts").update({ ...EMPTY, connected_at: null }).not("client_id", "is", null);
  if (token && !result.error) await fetch("https://oauth2.googleapis.com/revoke", { method: "POST", body: new URLSearchParams({ token }), signal: AbortSignal.timeout(5000) }).catch(() => {});
  return result;
}

/** Problema que a pessoa consegue entender ou resolver. */
export class YouTubeError extends Error {}
/** O Google encerrou o acesso: só um novo login resolve. */
export class EndedError extends Error {}
const REASON: Record<string, string> = {
  accessNotConfigured: "Falta ativar a YouTube Data API v3 no seu projeto do Google. Ative e espere uns minutos.",
  quotaExceeded: "O limite de hoje do YouTube acabou. Volta amanhã.",
  playlistNotFound: "O YouTube não deixa ver esta lista.",
};
/** A busca tem um limite só dela: 100 por dia, contados à parte do resto. */
const LIMIT = ["quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded"];
/** Conta do Google que nunca abriu o YouTube: não tem nada para mostrar. */
const NO_CHANNEL = ["channelNotFound", "youtubeSignupRequired"];

/** Leitura da conta. */
export async function readYouTube(supabase: SupabaseClient, shelf: Shelf, id: string, page: string): Promise<YouTubePage> {
  let token = await accessToken(supabase, false);
  if (!token) throw new EndedError();
  const get = async (path: string, params: Record<string, string>) => {
    const call = () => fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ maxResults: "50", ...params })}`,
      { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000), cache: "no-store" });
    let response = await call();
    if (response.status === 401) {
      token = await accessToken(supabase, true);
      if (!token) throw new EndedError();
      response = await call();
    }
    if (response.ok) return response.json();
    const reason = (await response.json().catch(() => null))?.error?.errors?.[0]?.reason ?? "";
    if (NO_CHANNEL.includes(reason)) return { items: [] };
    if (path === "search" && LIMIT.includes(reason)) throw new YouTubeError("As buscas de hoje acabaram: o YouTube libera 100 por dia. Voltam de madrugada, e suas playlists continuam abrindo.");
    throw new YouTubeError(REASON[reason] ?? `O YouTube não respondeu (${response.status}${reason && ` ${reason}`}).`);
  };
  const at: Record<string, string> = page ? { pageToken: page } : {};
  const out = (data: { nextPageToken?: string }, items: YouTubePage["items"]): YouTubePage => ({ items, next: data.nextPageToken });

  if (shelf === "playlists") { const d = await get("playlists", { part: "snippet,contentDetails", mine: "true", ...at }); return out(d, playlistRows(d.items)); }
  if (shelf === "curtidos") { const d = await get("videos", { part: "snippet,contentDetails", myRating: "like", ...at }); return out(d, videoRows(d.items)); }
  if (shelf === "inscricoes") { const d = await get("subscriptions", { part: "snippet", mine: "true", order: "alphabetical", ...at }); return out(d, channelRows(d.items)); }
  if (shelf === "busca") {
    const found = await get("search", { part: "snippet", q: id, regionCode: "BR", relevanceLanguage: "pt", ...at });
    const { videos, lists, channels } = splitFound(found.items);
    // Dono que não deixa tocar fora do YouTube fica de fora.
    const details = videos.length ? (await get("videos", { part: "snippet,contentDetails,status", id: videos.join(",") })).items ?? [] : [];
    return { ...out(found, videoRows(details.filter((v: { status?: { embeddable?: boolean } }) => v.status?.embeddable !== false))), lists, channels };
  }
  let list = id;
  if (shelf === "canal") {
    const { items } = await get("channels", { part: "contentDetails", id });
    list = items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!list) return { items: [] };
  }
  const d = await get("playlistItems", { part: "snippet", playlistId: list, ...at });
  return out(d, clipRows(d.items));
}
