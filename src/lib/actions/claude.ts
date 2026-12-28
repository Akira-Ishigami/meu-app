"use server";

import Anthropic from "@anthropic-ai/sdk";
import { sealKey } from "@/lib/claude-account";
import { requireUser } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { done, fail } from "./shared";

/** Confere a chave com a Anthropic antes de guardar, cifrada. A consulta de modelos não é cobrada. */
export async function saveClaudeKey(form: FormData): Promise<ActionResult> {
  const supabase = await requireUser();
  const apiKey = String(form.get("api_key") ?? "").trim();
  if (!/^sk-ant-[\w-]{20,300}$/.test(apiKey)) return { error: "A chave começa com sk-ant-. Copie de novo no Console da Anthropic." };
  try {
    await new Anthropic({ apiKey, timeout: 8000, maxRetries: 1 }).models.list({ limit: 1 });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError)
      return { error: "A Anthropic não aceitou esta chave. Confira se copiou inteira ou crie outra." };
    console.error("[claude]", error instanceof Error ? error.message : error);
    return { error: "Não consegui conferir a chave agora. Tente de novo em instantes." };
  }
  const { error } = await supabase.from("claude_accounts").upsert(sealKey(apiKey), { onConflict: "user_id" });
  return error ? fail(error) : done();
}

export async function removeClaudeKey(): Promise<ActionResult> {
  const supabase = await requireUser();
  const { error } = await supabase.from("claude_accounts").update({ api_key: null, key_end: null }).not("user_id", "is", null);
  return error ? fail(error) : done();
}

/** Retira a autorização dada ao Claude: os acessos dele param de renovar. */
export async function disconnectClaude(): Promise<ActionResult> {
  const supabase = await requireUser();
  const { data, error } = await supabase.auth.oauth.listGrants();
  if (error) return fail(error, "Não foi possível desconectar. Tente de novo.");
  for (const grant of data) {
    const { error } = await supabase.auth.oauth.revokeGrant({ clientId: grant.client.id });
    if (error) return fail(error, "Não foi possível desconectar. Tente de novo.");
  }
  const cleared = await supabase.from("claude_accounts").update({ seen_at: null }).not("user_id", "is", null);
  return cleared.error ? fail(cleared.error) : done();
}
