import type { SupabaseClient } from "@supabase/supabase-js";
import { buildInstallments, groupIds, installmentName, readInstallment, shiftId } from "./installments";

type Shared = { category: string; method: string };
type Failure = { message: string } | null;

/** Grava a compra em `count` parcelas e guarda as que sobraram de uma divisão anterior. */
export async function writeInstallments(supabase: SupabaseClient, first: { id: string; name: string; total: number; date: string } & Shared, count: number): Promise<Failure> {
  const rows = buildInstallments(first, count).map((r) => ({ ...r, category: first.category, method: first.method, archived_at: null }));
  const { error } = await supabase.from("expenses").upsert(rows);
  if (error) return error;
  return archiveInstallments(supabase, groupIds(first.id).slice(count));
}

export async function archiveInstallments(supabase: SupabaseClient, ids: string[]): Promise<Failure> {
  if (!ids.length) return null;
  return (await supabase.from("expenses").update({ archived_at: new Date().toISOString() }).in("id", ids).is("archived_at", null)).error;
}

/** Junta tudo e divide de novo, em outro número de vezes. O total não muda. */
export async function resplit(supabase: SupabaseClient, first: string, name: string, shared: Shared, count: number): Promise<Failure> {
  const { data, error } = await supabase.from("expenses").select("id, amount_cents, spent_on").in("id", groupIds(first)).is("archived_at", null).order("spent_on").returns<{ id: string; amount_cents: number; spent_on: string }[]>();
  if (error || !data.length) return error ?? { message: "Compra não encontrada." };
  const date = data.find((r) => r.id === first)?.spent_on ?? data[0].spent_on;
  return writeInstallments(supabase, { id: first, name, total: data.reduce((n, r) => n + r.amount_cents, 0), date, ...shared }, count);
}

/** Nome, categoria e pagamento valem para a compra toda. Valor e data são de cada parcela. */
export async function renameInstallments(supabase: SupabaseClient, first: string, name: string, shared: Shared, count: number): Promise<Failure> {
  const results = await Promise.all(Array.from({ length: count }, (_, i) =>
    supabase.from("expenses").update({ description: installmentName(name, i + 1, count), ...shared }).eq("id", shiftId(first, i)).is("archived_at", null)));
  return results.find((r) => r.error)?.error ?? null;
}

/** As outras parcelas da compra de que este gasto faz parte. */
export async function siblingsOf(supabase: SupabaseClient, id: string): Promise<string[]> {
  const { data } = await supabase.from("expenses").select("description").eq("id", id).maybeSingle<{ description: string }>();
  const part = data && readInstallment(data.description);
  return part ? groupIds(shiftId(id, 1 - part.at)).slice(0, part.of).filter((other) => other !== id) : [];
}
