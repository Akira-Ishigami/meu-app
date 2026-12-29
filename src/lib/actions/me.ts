"use server";

import { isShortLink, kindLabel, parseLink, titleUrl } from "@/lib/music";
import { requireUser } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { done, fail } from "./shared";

export async function saveName(form: FormData): Promise<ActionResult> {
  const supabase = await requireUser();
  const full_name = String(form.get("full_name") ?? "").replace(/\s+/g, " ").trim();
  if (full_name.length > 100) return { error: "Nome muito longo." };
  const { error } = await supabase.from("profiles").upsert({ full_name }, { onConflict: "user_id" });
  return error ? fail(error) : done();
}

/** Nome da música ou playlist, perguntado ao serviço dela. Sem resposta, a pessoa escreve. */
async function askTitle(url: string): Promise<string> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const data = response.ok ? await response.json() : null;
    return typeof data?.title === "string" ? data.title.trim().slice(0, 200) : "";
  } catch {
    return "";
  }
}

/** Só pergunta ao encurtador do Deezer para onde o link vai; não abre o destino. */
async function expand(link: string): Promise<string> {
  if (!isShortLink(link)) return link;
  const response = await fetch(link.trim(), { redirect: "manual", signal: AbortSignal.timeout(4000) }).catch(() => null);
  return response?.headers.get("location") ?? "";
}

export async function saveSong(form: FormData): Promise<ActionResult> {
  const supabase = await requireUser();
  const song = parseLink(await expand(String(form.get("link") ?? "").slice(0, 2000)));
  if (!song) return { error: "Cole um link do Spotify, YouTube, Deezer, Apple Music ou Tidal: em Compartilhar, toque em Copiar link." };
  const title = String(form.get("title") ?? "").trim().slice(0, 200) || (await askTitle(titleUrl(song))) || kindLabel(song);
  const { error } = await supabase.from("songs").insert({ ...song, title });
  return error ? fail(error) : done();
}

export async function saveSpotifyClient(form: FormData): Promise<ActionResult> {
  const supabase = await requireUser();
  const client_id = String(form.get("client_id") ?? "").trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(client_id)) return { error: "O Client ID tem 32 letras e números. Copie de novo no painel do Spotify." };
  // Código novo invalida a conexão feita com o anterior.
  const { error } = await supabase.from("spotify_accounts")
    .upsert({ client_id, refresh_token: null, access_token: null, expires_at: null, connected_at: null }, { onConflict: "user_id" });
  return error ? fail(error) : done();
}

export async function disconnectSpotify(): Promise<ActionResult> {
  const supabase = await requireUser();
  const { error } = await supabase.from("spotify_accounts")
    .update({ refresh_token: null, access_token: null, expires_at: null, connected_at: null }).not("client_id", "is", null);
  return error ? fail(error) : done();
}
