import type { SupabaseClient } from "@supabase/supabase-js";
import { seal, unseal } from "./secret-box";
import { unwrap } from "./supabase/unwrap";

const BOX = "claude";
type Account = { api_key: string | null; key_end: string | null; seen_at: string | null };

const load = async (supabase: SupabaseClient) =>
  unwrap(await supabase.from("claude_accounts").select("api_key, key_end, seen_at").maybeSingle<Account>());

/** Abre no Claude a janela de novo conector já preenchida. A pessoa ainda confere e confirma lá. */
export const connectorUrl = (address: string) =>
  `https://claude.ai/customize/connectors?${new URLSearchParams({ modal: "add-custom-connector", connectorName: "Meu Dia", connectorUrl: address })}`;

export const sealKey = (apiKey: string) => ({ api_key: seal(BOX, apiKey), key_end: apiKey.slice(-4) });

/** Chave da conversa dentro do app: a cadastrada na tela vale antes da variável de ambiente. */
export async function chatKey(supabase: SupabaseClient): Promise<string | null> {
  return unseal(BOX, (await load(supabase))?.api_key ?? null) ?? (process.env.ANTHROPIC_API_KEY || null);
}

export async function claudeStatus(supabase: SupabaseClient) {
  const row = await load(supabase);
  const saved = unseal(BOX, row?.api_key ?? null) !== null;
  return { seenAt: row?.seen_at ?? null, keyEnd: saved ? row!.key_end : null, chat: saved || Boolean(process.env.ANTHROPIC_API_KEY) };
}
