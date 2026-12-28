import type { SupabaseClient } from "@supabase/supabase-js";
import { unwrap } from "./supabase/unwrap";

export async function loadName(supabase: SupabaseClient): Promise<string> {
  const row = unwrap(await supabase.from("profiles").select("full_name").maybeSingle()) as { full_name: string } | null;
  return row?.full_name ?? "";
}
