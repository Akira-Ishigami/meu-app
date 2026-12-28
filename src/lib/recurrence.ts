import { addDays, daysInMonth, formatRelative, hhmm, weekday } from "./dates";
import type { Reminder } from "./types";

export type Rule = Pick<
  Reminder,
  "frequency" | "weekdays" | "month_day" | "time" | "start_date" | "end_date"
>;

export function occursOn(rule: Rule, date: string): boolean {
  if (date < rule.start_date) return false;
  if (rule.frequency === "unica") return date === rule.start_date;
  if (rule.end_date && date > rule.end_date) return false;
  if (rule.frequency === "diaria") return true;
  if (rule.frequency === "semanal") return rule.weekdays.includes(weekday(date));
  // Dia 31 em mês mais curto cai no último dia do mês.
  return Number(date.slice(8)) === Math.min(rule.month_day ?? 1, daysInMonth(date));
}

/** Próxima data em que o lembrete toca, a partir de agora (inclusive). */
export function nextOccurrence(rule: Rule, now: { date: string; time: string }): string | null {
  let date = now.date > rule.start_date ? now.date : rule.start_date;
  // O maior intervalo possível é de um mês, então 62 dias bastam.
  for (let i = 0; i < 62; i++, date = addDays(date, 1)) {
    if (date === now.date && hhmm(rule.time) < now.time) continue;
    if (occursOn(rule, date)) return date;
  }
  return null;
}

export const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function describeRule(rule: Rule, today: string): string {
  const time = hhmm(rule.time);
  switch (rule.frequency) {
    case "unica":
      return `${formatRelative(rule.start_date, today)}, ${time}`;
    case "diaria":
      return `Todo dia, ${time}`;
    case "semanal":
      return `${[...rule.weekdays].sort().map((d) => WEEKDAYS[d]).join(", ")}, ${time}`;
    case "mensal":
      return `Todo dia ${rule.month_day} do mês, ${time}`;
  }
}
