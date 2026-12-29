"use server";

import { z } from "zod";
import { isPushService } from "@/lib/push";
import type { ActionResult } from "@/lib/types";
import { requireUser } from "@/lib/supabase/server";

const schema = z.object({
  endpoint: z.string().max(2000).refine(isPushService),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(10).max(100) }),
});

/** Chave pública do envio, ou null enquanto o servidor de avisos não foi preparado. */
export async function pushKey(): Promise<string | null> {
  const { data } = await (await requireUser()).rpc("push_key");
  return typeof data === "string" ? data : null;
}

/** Pede um aviso de teste: sai na próxima rodada do agendador, em até um minuto. */
export async function testPush(): Promise<ActionResult> {
  const supabase = await requireUser();
  const { data, error } = await supabase.from("push_subscriptions").update({ test_at: new Date().toISOString() }).is("archived_at", null).select("id");
  if (error) console.error("[push]", error.message);
  return error || !data.length ? { error: "Este aparelho ainda não está inscrito. Feche e abra o app e tente de novo." } : {};
}

/** Guarda o endereço de aviso deste aparelho. */
export async function savePush(raw: unknown): Promise<boolean> {
  const supabase = await requireUser();
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return false;
  const { endpoint, keys } = parsed.data;
  const { error } = await supabase.from("push_subscriptions").upsert({ endpoint, ...keys, archived_at: null }, { onConflict: "user_id,endpoint" });
  if (error) console.error("[push]", error.message);
  return !error;
}

/** Aposenta um endereço de aviso que este aparelho deixou de usar. */
export async function dropPush(endpoint: string): Promise<void> {
  const supabase = await requireUser();
  const { error } = await supabase.from("push_subscriptions").update({ archived_at: new Date().toISOString() }).eq("endpoint", String(endpoint));
  if (error) console.error("[push]", error.message);
}
