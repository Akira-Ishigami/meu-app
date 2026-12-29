import type { SupabaseClient } from "@supabase/supabase-js";
import type { Entry } from "./agenda";
import { passageHref } from "./bible";
import { diffDays, nowLocal } from "./dates";
import { occursOn } from "./recurrence";
import { unwrap } from "./supabase/unwrap";
import type { ReadingDay, ReadingPlan, Reminder } from "./types";

export type ReadingState = {
  plan: ReadingPlan;
  days: ReadingDay[];
  /** Leitura em destaque: a de hoje já lida ou a primeira pendente. */
  current: ReadingDay | null;
  late: number;
  readCount: number;
};

export function readingState(plan: ReadingPlan, days: ReadingDay[], today: string): ReadingState {
  const todayNumber = diffDays(plan.start_date, today) + 1;
  const firstUnread = days.find((d) => !d.read_at) ?? null;
  const todayDay = days.find((d) => d.day_number === todayNumber);
  const upToDate = !firstUnread || firstUnread.day_number > todayNumber;
  return {
    plan,
    days,
    current: upToDate && todayDay ? todayDay : firstUnread,
    // O dia de hoje ainda não conta como atraso.
    late: days.filter((d) => !d.read_at && d.day_number < todayNumber).length,
    readCount: days.filter((d) => d.read_at).length,
  };
}

export async function loadReading(supabase: SupabaseClient, today: string): Promise<ReadingState | null> {
  const plan = unwrap(
    await supabase.from("reading_plans").select("id, name, start_date, archived_at").is("archived_at", null).maybeSingle<ReadingPlan>(),
  );
  if (!plan) return null;
  const days = unwrap(
    await supabase.from("reading_plan_days").select("id, day_number, passages, read_at").eq("plan_id", plan.id).order("day_number").returns<ReadingDay[]>(),
  );
  return readingState(plan, days ?? [], today);
}

/** Marca a leitura e acompanha com o lembrete de hoje ligado ao mesmo plano. Devolve false se o dia não existe. */
export async function markRead(supabase: SupabaseClient, id: string, read: boolean): Promise<boolean> {
  const completedAt = read ? new Date().toISOString() : null;
  const day = unwrap(await supabase.from("reading_plan_days").update({ read_at: completedAt }).eq("id", id).select("plan_id").maybeSingle());
  if (!day) return false;
  const today = nowLocal().date;
  const reminders = unwrap(await supabase.from("reminders").select("*").eq("reading_plan_id", day.plan_id).eq("active", true)
    .is("archived_at", null).returns<Reminder[]>()) ?? [];
  const rows = reminders.filter((r) => occursOn(r, today))
    .map((r) => ({ reminder_id: r.id, occurrence_on: today, completed_at: completedAt }));
  if (rows.length) unwrap(await supabase.from("reminder_completions").upsert(rows, { onConflict: "reminder_id,occurrence_on" }));
  return true;
}

/**
 * Coloca a leitura do dia entre os itens de hoje: no horário do lembrete ligado ao plano
 * ou, se não houver lembrete, sem horário.
 */
export function withReading(entries: Entry[], reading: ReadingState | null, today: string): Entry[] {
  const day = reading?.current;
  if (!reading || !day || reading.plan.start_date > today) return entries;
  const linked = entries.find((e) => e.date === today && e.planId === reading.plan.id);
  const entry: Entry = {
    kind: "leitura", id: day.id, date: today, time: linked?.time ?? null, endTime: null, title: `Ler ${day.passages}`,
    note: `Leitura bíblica, dia ${day.day_number} de ${reading.days.length}${reading.late ? `, ${reading.late} em atraso` : ""}`,
    done: Boolean(day.read_at), href: passageHref(day.passages), missed: linked?.missed, rings: linked?.rings, since: linked?.since,
  };
  if (linked) return entries.map((e) => (e === linked ? entry : e));
  const at = entries.findIndex((e) => e.date > today || (e.date === today && e.time));
  return at < 0 ? [...entries, entry] : entries.toSpliced(at, 0, entry);
}
