import { addDays, formatMonth, formatRelative, formatShort, formatWeekday, weekday } from "./dates";
import { monthEnd, monthStart, nextMonth, previousMonth } from "./finance";

export const PERIODS = { dia: "Dia", semana: "Semana", mes: "Mês", ano: "Ano" } as const;
export type Period = keyof typeof PERIODS;

export const isPeriod = (value: unknown): value is Period => typeof value === "string" && Object.hasOwn(PERIODS, value);

/** Primeiro e último dia do período que contém a data. A semana vai de domingo a sábado. */
export function periodRange(period: Period, date: string): { from: string; to: string } {
  if (period === "dia") return { from: date, to: date };
  if (period === "semana") return { from: addDays(date, -weekday(date)), to: addDays(date, 6 - weekday(date)) };
  if (period === "mes") return { from: monthStart(date), to: monthEnd(date) };
  return { from: `${date.slice(0, 4)}-01-01`, to: `${date.slice(0, 4)}-12-31` };
}

/** Uma data no período vizinho. */
export function shiftPeriod(period: Period, date: string, step: 1 | -1): string {
  if (period === "dia") return addDays(date, step);
  if (period === "semana") return addDays(date, step * 7);
  if (period === "mes") return step === 1 ? nextMonth(date) : previousMonth(date);
  return `${Number(date.slice(0, 4)) + step}-01-01`;
}

export function periodLabel(period: Period, date: string, today: string): string {
  const { from, to } = periodRange(period, date);
  if (period === "dia") return formatRelative(date, today);
  if (period === "semana") return `${formatShort(from)} a ${formatShort(to)}`;
  return period === "mes" ? formatMonth(date) : date.slice(0, 4);
}

export type Point = { label: string; tick: string; earned: number; spent: number };

/** Uma coluna por dia da semana ou por mês do ano. */
export const dayPoint = (day: string, earned: number, spent: number): Point =>
  ({ label: `${formatWeekday(day)}, ${formatShort(day)}`, tick: formatWeekday(day).slice(0, 3), earned, spent });
export const monthPoint = (month: string, earned: number, spent: number): Point =>
  ({ label: formatMonth(month), tick: formatMonth(month).slice(0, 1).toUpperCase(), earned, spent });
