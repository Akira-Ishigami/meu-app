import type { SupabaseClient } from "@supabase/supabase-js";
import type { Answer } from "./answers";
import { addDays, daysInMonth, diffDays, hhmm, weekday } from "./dates";
import { dueDate, monthStart, type Bill } from "./finance";
import { HOLIDAY_LABEL, holidaysBetween, isDayOff } from "./holidays";
import { formatMoney } from "./money";
import { occursOn } from "./recurrence";
import { unwrap } from "./supabase/unwrap";
import type { Reminder, Task } from "./types";

export type Repeat = "nenhuma" | "semanal" | "anual";
export const EVENT_CATEGORIES = { compromisso: "Compromisso", evento: "Evento", aniversario: "Aniversário" } as const;
export type EventCategory = keyof typeof EVENT_CATEGORIES;
export type CalendarEvent = {
  id: string;
  title: string;
  details: string;
  location: string;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  repeat: Repeat;
  category: EventCategory;
  rings: boolean;
  updated_at: string;
};

export function eventOccursOn(event: Pick<CalendarEvent, "event_date" | "repeat">, date: string): boolean {
  if (date < event.event_date) return false;
  if (event.repeat === "nenhuma") return date === event.event_date;
  if (event.repeat === "semanal") return weekday(date) === weekday(event.event_date);
  const [month, day] = [event.event_date.slice(5, 7), Number(event.event_date.slice(8))];
  // 29 de fevereiro é lembrado no dia 28 em ano comum.
  return date.slice(5, 7) === month && Number(date.slice(8)) === Math.min(day, daysInMonth(date));
}

export type Entry = {
  kind: "compromisso" | "tarefa" | "lembrete" | "conta" | "leitura" | "feriado" | "data";
  id: string;
  date: string;
  time: string | null;
  endTime: string | null;
  /** Tela do app onde isto é feito. */
  href?: string;
  title: string;
  note: string;
  /** null: não tem o que marcar (compromisso, feriado ou data). */
  done: boolean | null;
  /** Resposta a "Já fez?" quando não foi feito. */
  missed?: Answer;
  event?: CalendarEvent;
  /** O registro inteiro, para abrir a edição na própria linha. */
  task?: Task;
  reminder?: Reminder;
  bill?: Bill;
  /** Feriado de verdade; ponto facultativo e data comemorativa ficam de fora. */
  dayOff?: boolean;
  /** Plano de leitura ligado ao lembrete. */
  planId?: string | null;
  /** Toca como despertador. */
  rings?: boolean;
  /** Quando foi salvo pela última vez. */
  since?: string;
};

export const forgotNote = (times: number) => (times > 0 ? `Esquecida ${times} ${times === 1 ? "vez" : "vezes"}` : "");

export const datesBetween = (from: string, to: string) =>
  Array.from({ length: diffDays(from, to) + 1 }, (_, i) => addDays(from, i));

/** Junta feriados, compromissos, tarefas com data, lembretes e contas do período, em ordem de horário. */
export async function loadAgenda(supabase: SupabaseClient, from: string, to: string): Promise<Entry[]> {
  const dates = datesBetween(from, to);
  const months = [...new Set(dates.map(monthStart))];
  const [events, tasks, reminders, completions, bills, payments] = await Promise.all([
    supabase.from("events").select("*").is("archived_at", null).lte("event_date", to)
      .or(`repeat.neq.nenhuma,event_date.gte.${from}`).returns<CalendarEvent[]>(),
    supabase.from("tasks").select("*").is("archived_at", null).gte("due_date", from).lte("due_date", to).returns<Task[]>(),
    supabase.from("reminders").select("*").is("archived_at", null).eq("active", true).returns<Reminder[]>(),
    supabase.from("reminder_completions").select("reminder_id, occurrence_on, completed_at, answer")
      .gte("occurrence_on", from).lte("occurrence_on", to),
    supabase.from("bills").select("*").is("archived_at", null).returns<Bill[]>(),
    supabase.from("bill_payments").select("bill_id, month").in("month", months).not("paid_at", "is", null),
  ]);
  const answers = new Map((unwrap(completions) ?? []).map((c) => [c.reminder_id + c.occurrence_on, c]));
  const paid = new Set((unwrap(payments) ?? []).map((p) => p.bill_id + p.month));

  const entries: Entry[] = [
    ...holidaysBetween(from, to).map((h) => ({
      kind: h.kind === "data" ? "data" as const : "feriado" as const, id: h.name, date: h.date, time: null, endTime: null,
      title: h.name, note: HOLIDAY_LABEL[h.kind], done: null, dayOff: isDayOff(h.kind),
    })),
    ...(unwrap(events) ?? []).flatMap((event) =>
      dates.filter((d) => eventOccursOn(event, d)).map((date) => ({
        kind: "compromisso" as const, id: event.id, date, event, title: event.title, done: null, rings: event.rings, since: event.updated_at,
        time: event.start_time && hhmm(event.start_time), endTime: event.end_time && hhmm(event.end_time),
        note: [event.category !== "compromisso" && EVENT_CATEGORIES[event.category], event.location || event.details].filter(Boolean).join(", ")
          || (event.repeat === "anual" ? "Todo ano" : "Compromisso"),
      }))),
    ...(unwrap(tasks) ?? []).map((t) => ({
      kind: "tarefa" as const, id: t.id, task: t, date: t.due_date!, time: t.due_time && hhmm(t.due_time), endTime: null,
      title: t.title, note: forgotNote(t.forgot) || "Tarefa", done: t.status === "concluida", rings: t.rings, since: t.updated_at,
    })),
    ...(unwrap(reminders) ?? []).flatMap((r) =>
      dates.filter((d) => occursOn(r, d)).map((date) => ({
        kind: "lembrete" as const, id: r.id, reminder: r, date, time: hhmm(r.time), endTime: null,
        title: r.title, note: r.details || "Lembrete", done: Boolean(answers.get(r.id + date)?.completed_at), missed: answers.get(r.id + date)?.answer ?? undefined, planId: r.reading_plan_id, rings: r.rings, since: r.updated_at,
      }))),
    ...(unwrap(bills) ?? []).flatMap((b) =>
      months.map((m) => dueDate(b, m)).filter((d) => d >= from && d <= to).map((date) => ({
        kind: "conta" as const, id: b.id, bill: b, date, time: null, endTime: null,
        title: b.name, note: `Conta de ${formatMoney(b.amount_cents)}`, done: paid.has(b.id + monthStart(date)),
      }))),
  ];
  // Sem horário vem primeiro, como "o dia todo".
  return entries.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
}
