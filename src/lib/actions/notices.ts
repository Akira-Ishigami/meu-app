"use server";

import { createHash, randomBytes } from "node:crypto";
import { readNotice, type Reading } from "@/lib/notices";
import { requireUser } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { done, fail, isId } from "./shared";

/** Cria a chave do iPhone e aposenta a anterior. Só aparece agora: o banco guarda apenas o código derivado. */
export async function createCaptureKey(): Promise<{ key?: string; error?: string }> {
  const supabase = await requireUser();
  const key = randomBytes(32).toString("base64url");
  const { error } = await supabase.from("capture_keys").upsert(
    { key_hash: createHash("sha256").update(key).digest("hex"), archived_at: null, last_used_at: null }, { onConflict: "user_id" });
  if (error) return { error: fail(error).error };
  done();
  return { key };
}

export async function stopCapture(): Promise<ActionResult> {
  const supabase = await requireUser();
  const { error } = await supabase.from("capture_keys").update({ archived_at: new Date().toISOString() }).is("archived_at", null);
  return error ? fail(error) : done();
}

/** Mostra o que o app entenderia, sem gravar nada. */
export async function tryNotice(text: string): Promise<Reading> {
  await requireUser();
  return readNotice(String(text).slice(0, 40_000));
}

export async function resolveNotice(id: string, as: "gasto" | "ganho" | "ignorar"): Promise<ActionResult> {
  const supabase = await requireUser();
  if (!isId(id) || !["gasto", "ganho", "ignorar"].includes(as)) return { error: "Aviso inválido." };
  const { error } = await supabase.rpc("resolve_notice", { p_id: id, p_as: as });
  return error ? fail(error) : done();
}
