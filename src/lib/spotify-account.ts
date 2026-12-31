import type { SupabaseClient } from "@supabase/supabase-js";
import { seal, unseal } from "./secret-box";
import { unwrap } from "./supabase/unwrap";

export const SPOTIFY_COOKIE = "md_spotify";
export const CALLBACK = "/api/spotify/volta";
/** Sem as três primeiras, o tocador responde "Invalid token scopes" e não toca. */
const SCOPES = "streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state playlist-read-private playlist-read-collaborative user-library-read user-read-recently-played";
const BOX = "spotify";
const isLocal = (origin: string) => /^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(origin);

/** O Spotify não aceita "localhost": no computador a volta é por 127.0.0.1. */
export const redirectUri = (origin: string) => (isLocal(origin) ? origin.replace("localhost", "127.0.0.1") : origin) + CALLBACK;

export const authorizeUrl = (clientId: string, origin: string, state: string, challenge: string) =>
  `https://accounts.spotify.com/authorize?${new URLSearchParams({
    client_id: clientId, response_type: "code", redirect_uri: redirectUri(origin), state, scope: SCOPES, code_challenge_method: "S256", code_challenge: challenge,
  })}`;

type Account = { connected_at: string | null; client_id: string; refresh_token: string | null; access_token: string | null; expires_at: string | null };
const load = async (supabase: SupabaseClient) =>
  unwrap(await supabase.from("spotify_accounts").select("client_id, refresh_token, access_token, expires_at, connected_at").maybeSingle<Account>());

/** A autorização vale 180 dias, contados do login, e renovar o acesso não aumenta o prazo. Pede de novo 10 dias antes. */
export const needsLogin = (connectedAt: string | null, connected: boolean, now = Date.now()) =>
  connectedAt !== null && (!connected || now - Date.parse(connectedAt) > 170 * 86_400_000);

export async function spotifyStatus(supabase: SupabaseClient): Promise<{ clientId: string; connected: boolean; renew: boolean }> {
  const row = await load(supabase);
  const connected = unseal(BOX, row?.refresh_token ?? null) !== null;
  return { clientId: row?.client_id ?? "", connected, renew: needsLogin(row?.connected_at ?? null, connected) };
}

type Tokens = { access_token: string; expires_in: number; refresh_token?: string };
async function ask(body: Record<string, string>): Promise<Tokens | "recusado"> {
  const response = await fetch("https://accounts.spotify.com/api/token", { method: "POST", body: new URLSearchParams(body), signal: AbortSignal.timeout(8000) });
  if (response.ok) return response.json();
  const { error } = await response.json().catch(() => ({ error: "" }));
  if (error === "invalid_grant") return "recusado";
  throw new Error(`Spotify respondeu ${response.status} ${error}`);
}

const pack = (t: Tokens) => ({
  access_token: seal(BOX, t.access_token), expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
  ...(t.refresh_token && { refresh_token: seal(BOX, t.refresh_token) }),
});

/** Troca o código da volta pelos acessos. */
export async function connect(supabase: SupabaseClient, clientId: string, origin: string, code: string, verifier: string): Promise<boolean> {
  const tokens = await ask({ grant_type: "authorization_code", code, redirect_uri: redirectUri(origin), client_id: clientId, code_verifier: verifier });
  if (tokens === "recusado" || !tokens.refresh_token) return false;
  unwrap(await supabase.from("spotify_accounts").update({ ...pack(tokens), connected_at: new Date().toISOString() }).eq("client_id", clientId));
  return true;
}

/** Acesso válido por pelo menos um minuto, ou null se for preciso conectar de novo. */
export async function accessToken(supabase: SupabaseClient, fresh = false): Promise<{ token: string; expires: number } | null> {
  const row = await load(supabase);
  const refresh = unseal(BOX, row?.refresh_token ?? null);
  if (!row || !refresh) return null;
  const current = unseal(BOX, row.access_token);
  const expires = Date.parse(row.expires_at ?? "") || 0;
  if (!fresh && current && expires > Date.now() + 60_000) return { token: current, expires };

  const tokens = await ask({ grant_type: "refresh_token", refresh_token: refresh, client_id: row.client_id });
  if (tokens !== "recusado") {
    const values = pack(tokens);
    unwrap(await supabase.from("spotify_accounts").update(values).eq("client_id", row.client_id));
    return { token: tokens.access_token, expires: Date.parse(values.expires_at) };
  }
  // O código de renovação vale uma vez: outra aba pode ter renovado no mesmo instante.
  const again = await load(supabase);
  const newer = again && again.refresh_token !== row.refresh_token ? unseal(BOX, again.access_token) : null;
  if (newer) return { token: newer, expires: Date.parse(again!.expires_at!) };
  unwrap(await supabase.from("spotify_accounts").update({ refresh_token: null, access_token: null, expires_at: null }).eq("refresh_token", row.refresh_token!));
  return null;
}
