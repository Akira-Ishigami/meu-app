import type { SupabaseClient } from "@supabase/supabase-js";
import type { Entry } from "./agenda";
import { addDays, formatRelative, hhmm, weekday } from "./dates";
import { WEEKDAYS } from "./recurrence";
import type { ToneName } from "./sound";
import { unwrap } from "./supabase/unwrap";

export const LEVELS = { facil: "Fácil: 14 + 8", media: "Média: 47 + 36", dificil: "Difícil: 7 x 14 + 23" } as const;
export type Level = keyof typeof LEVELS;
export const ALARM_KINDS = { acordar: "Acordar", dormir: "Hora de dormir", geral: "Outro" } as const;
export type AlarmKind = keyof typeof ALARM_KINDS;
export const QUESTIONS = 4;
/** Sugestão de cada tipo: o de acordar e o de dormir já aparecem prontos na tela. */
export const ALARM_START: Record<AlarmKind, { title: string; time: string; weekdays: number[]; tone: ToneName; math: boolean }> = {
  acordar: { title: "Acordar", time: "06:00", weekdays: [1, 2, 3, 4, 5], tone: "classico", math: true },
  dormir: { title: "Dormir", time: "22:30", weekdays: [0, 1, 2, 3, 4, 5, 6], tone: "suave", math: false },
  geral: { title: "", time: "", weekdays: [], tone: "sino", math: false },
};

export type Alarm = {
  id: string; title: string; kind: AlarmKind; time: string; weekdays: number[]; once_on: string | null;
  math: boolean; level: Level; tone: ToneName; active: boolean; updated_at: string;
};

/** Um toque com data e hora: de um despertador ou de uma atividade. */
export type Ring = {
  key: string; title: string; date: string; time: string; kind: AlarmKind | "atividade";
  math: boolean; level: Level; tone: ToneName;
  /** Última mudança: o que já tinha passado quando foi salvo não toca atrasado. */
  since: string;
  entry?: Pick<Entry, "kind" | "id" | "date">;
};

/** Porto Velho não tem horário de verão. */
export const momentOf = (date: string, time: string) => Date.parse(`${date}T${hhmm(time)}:00-04:00`);

export const ringOf = (a: Alarm, date: string): Ring => ({
  key: `${a.id}@${date}T${hhmm(a.time)}`, title: a.title, date, time: hhmm(a.time), kind: a.kind,
  math: a.math, level: a.level, tone: a.tone, since: a.updated_at,
});

export const alarmRings = (alarms: Alarm[], dates: string[]): Ring[] =>
  alarms.filter((a) => a.active).flatMap((a) =>
    dates.filter((d) => (a.weekdays.length ? a.weekdays.includes(weekday(d)) : a.once_on === d)).map((d) => ringOf(a, d)));

/** Tarefas, lembretes e compromissos marcados para tocar e ainda não feitos. */
export const entryRings = (entries: Entry[], tone: ToneName): Ring[] =>
  entries.filter((e) => e.rings && e.time && !e.done && !e.missed).map((e) => ({
    key: `${e.kind}${e.id}@${e.date}T${e.time}`, title: e.title, date: e.date, time: e.time!, kind: "atividade" as const,
    math: false, level: "media" as const, tone, since: e.since ?? "", entry: { kind: e.kind, id: e.id, date: e.date },
  }));

// Aberto depois da hora, ainda toca dentro deste prazo. O de contas não escapa tão fácil.
const LATE_MS = 60 * 60_000;
const LATE_MATH_MS = 3 * LATE_MS;

export type RingState = { stopped: string[]; snooze: Record<string, number> };

export function dueRing(rings: Ring[], state: RingState, now: number): Ring | undefined {
  return rings.filter((r) => {
    const at = momentOf(r.date, r.time);
    return at <= now && now - at < (r.math ? LATE_MATH_MS : LATE_MS) && !(at <= Date.parse(r.since))
      && !state.stopped.includes(r.key) && (state.snooze[r.key] ?? 0) <= now;
  }).sort((a, b) => Number(b.math) - Number(a.math) || momentOf(a.date, a.time) - momentOf(b.date, b.time))[0];
}

export const nextRing = (rings: Ring[], now: number): Ring | undefined =>
  rings.filter((r) => momentOf(r.date, r.time) > now).sort((a, b) => momentOf(a.date, a.time) - momentOf(b.date, b.time))[0];

/** Próxima data em que este horário ainda não passou. */
export const nextDate = (time: string, now: { date: string; time: string }) => (hhmm(time) > now.time ? now.date : addDays(now.date, 1));

/** Despertador de uma vez só que já passou conta como desligado. */
export const isOn = (a: Alarm, now: number) => a.active && (a.weekdays.length > 0 || momentOf(a.once_on!, a.time) > now);

export function describeDays(a: Pick<Alarm, "weekdays" | "once_on">, today: string): string {
  const days = [...a.weekdays].sort();
  if (!days.length) return `Uma vez, ${formatRelative(a.once_on!, today).toLowerCase()}`;
  const key = days.join("");
  return key === "0123456" ? "Todo dia" : key === "12345" ? "Segunda a sexta" : key === "06" ? "Fim de semana" : days.map((d) => WEEKDAYS[d]).join(", ");
}

/** Conta sem resposta negativa nem quebrada. */
export function question(level: Level, random = Math.random): { text: string; answer: number } {
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  if (level === "dificil") {
    const [a, b, c] = [between(6, 9), between(12, 19), between(11, 49)];
    return { text: `${a} x ${b} + ${c}`, answer: a * b + c };
  }
  const [a, b] = level === "facil" ? [between(11, 19), between(3, 9)] : [between(26, 89), between(17, 39)];
  return random() < 0.5 ? { text: `${a} + ${b}`, answer: a + b } : { text: `${Math.max(a, b)} - ${Math.min(a, b)}`, answer: Math.abs(a - b) };
}

/** Tempo entre dormir e acordar, também quando passa da meia-noite: "8h10". */
export function sleepLength(from: string, to: string): string {
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const total = (minutes(to) - minutes(from) + 1440) % 1440;
  return `${Math.floor(total / 60)}h${total % 60 ? String(total % 60).padStart(2, "0") : ""}`;
}

export const loadAlarms = async (supabase: SupabaseClient): Promise<Alarm[]> =>
  unwrap(await supabase.from("alarms").select("id, title, kind, time, weekdays, once_on, math, level, tone, active, updated_at")
    .is("archived_at", null).order("time").returns<Alarm[]>()) ?? [];
