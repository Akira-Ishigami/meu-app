"use server";

import { createHash, randomBytes } from "node:crypto";
import { requireUser } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { done, fail } from "./shared";

/** Cria o endereço do calendário e aposenta o anterior. Só aparece agora: o banco guarda apenas o código derivado. */
export async function createCalendarKey(): Promise<{ key?: string; error?: string }> {
  const supabase = await requireUser();
  const key = randomBytes(32).toString("base64url");
  const { error } = await supabase.from("calendar_keys").upsert(
    { key_hash: createHash("sha256").update(key).digest("hex"), archived_at: null, last_used_at: null }, { onConflict: "user_id" });
  if (error) return { error: fail(error).error };
  done();
  return { key };
}

export async function stopCalendar(): Promise<ActionResult> {
  const supabase = await requireUser();
  const { error } = await supabase.from("calendar_keys").update({ archived_at: new Date().toISOString() }).is("archived_at", null);
  return error ? fail(error) : done();
}
