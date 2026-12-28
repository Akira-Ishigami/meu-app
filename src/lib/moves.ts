import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, daysInMonth } from "./dates";
import { monthStart, nextMonth, previousMonth, type Category, type Method } from "./finance";
import { dayPoint, monthPoint, periodRange, type Period, type Point } from "./period";
import { unwrap } from "./supabase/unwrap";
import { normalizeSearch } from "./text";

export type Move = {
  kind: "ganho" | "gasto";
  id: string;
  day: string;
  description: string;
  amount_cents: number;
  category: Category | null;
  method: Method | null;
  photo_id: string | null;
};

export type MoveFilter = { from: string | null; to: string | null; text: string; kind: "tudo" | "ganhos" | "gastos"; category: Category | null };
export type MoveList = { moves: Move[]; matches: number; earned: number; spent: number };
export type PeriodTotals = { points: Point[]; earned: number; spent: number; categories: { category: Category; total: number }[] };

export const MOVE_LIMIT = 200;

export async function searchMoves(supabase: SupabaseClient, f: MoveFilter): Promise<MoveList> {
  const rows = (unwrap(await supabase.rpc("search_moves", {
    p_from: f.from, p_to: f.to, p_text: f.text, p_kind: f.kind, p_category: f.category, p_limit: MOVE_LIMIT,
  })) ?? []) as (Move & Omit<MoveList, "moves">)[];
  const { matches = 0, earned = 0, spent = 0 } = rows[0] ?? {};
  return { moves: rows, matches, earned, spent };
}

const total = (points: Point[], key: "earned" | "spent") => points.reduce((n, p) => n + p[key], 0);

export async function periodTotals(supabase: SupabaseClient, period: Period, date: string): Promise<PeriodTotals> {
  const { from, to } = periodRange(period, date);
  const [rows, categories] = await Promise.all([
    supabase.rpc(period === "ano" ? "month_totals" : "day_totals", { p_from: from, p_to: to }),
    supabase.rpc("category_totals", { p_from: from, p_to: to }),
  ]);
  const points = ((unwrap(rows) ?? []) as { day?: string; month?: string; earned: number; spent: number }[])
    .map((r) => (r.month ? monthPoint(r.month, r.earned, r.spent) : dayPoint(r.day!, r.earned, r.spent)));
  return { points, earned: total(points, "earned"), spent: total(points, "spent"), categories: (unwrap(categories) ?? []) as PeriodTotals["categories"] };
}

// ---- Exemplo: valores de mentira, só para ver o gráfico. Nunca vão para o banco.

const EXAMPLE: [day: number, description: string, reais: number, category: Category | null][] = [
  [1, "Mercado", 180, "mercado"], [3, "Gasolina", 90, "transporte"], [5, "Salário", 3200, null], [6, "Aluguel", 1100, "moradia"],
  [8, "Mercado", 240, "mercado"], [10, "Conta de luz", 175, "contas"], [11, "Farmácia", 62, "saude"], [13, "Pizza", 75, "alimentacao"],
  [15, "Internet", 100, "contas"], [16, "Mercado", 210, "mercado"], [18, "Cinema", 48, "lazer"], [20, "Conserto da moto", 1400, "transporte"],
  [22, "Lanche", 32, "alimentacao"], [23, "Serviço extra", 650, null], [25, "Presente", 120, "compras"], [27, "Mercado", 160, "mercado"], [28, "Almoço fora", 45, "alimentacao"], [28, "Venda de usados", 150, null],
];

/** Dois anos de lançamentos inventados até hoje, sempre iguais para a mesma data. */
export function exampleMoves(today: string): Move[] {
  const moves: Move[] = [];
  let month = monthStart(today);
  for (let m = 0; m < 24; m++, month = previousMonth(month))
    EXAMPLE.forEach(([day, description, reais, category], i) => {
      const date = addDays(month, Math.min(day, daysInMonth(month)) - 1);
      // Um mês não é igual ao outro: cada valor sobe ou desce até 30%.
      // O conserto pesa mês sim, mês não, para as linhas se cruzarem em alguns meses.
      const vary = description === "Salário" || description === "Aluguel" ? 1 : description === "Conserto da moto" ? (m % 2 ? 0.3 : 1) : 0.7 + (((m * 7 + i * 13) % 13) / 13) * 0.6;
      if (date <= today) moves.push({
        kind: category ? "gasto" : "ganho", id: `exemplo-${m}-${i}`, day: date, description, amount_cents: Math.round(reais * vary) * 100,
        category, method: category ? "pix" : null, photo_id: null,
      });
    });
  return moves.sort((a, b) => b.day.localeCompare(a.day));
}

const sumOf = (moves: Move[], kind: Move["kind"]) => moves.reduce((n, m) => n + (m.kind === kind ? m.amount_cents : 0), 0);

export function filterMoves(all: Move[], f: MoveFilter): MoveList {
  const words = normalizeSearch(f.text).split(/\s+/).filter(Boolean);
  const found = all.filter((m) =>
    (!f.from || m.day >= f.from) && (!f.to || m.day <= f.to) && (!f.category || m.category === f.category) &&
    (f.kind === "tudo" || f.kind === `${m.kind}s`) && words.every((w) => normalizeSearch(m.description).includes(w)));
  return { moves: found.slice(0, MOVE_LIMIT), matches: found.length, earned: sumOf(found, "ganho"), spent: sumOf(found, "gasto") };
}

export function exampleTotals(all: Move[], period: Period, date: string): PeriodTotals {
  const { from, to } = periodRange(period, date);
  const inside = all.filter((m) => m.day >= from && m.day <= to);
  const points: Point[] = [];
  for (let day = from; day <= to; day = period === "ano" ? nextMonth(day) : addDays(day, 1)) {
    const here = inside.filter((m) => (period === "ano" ? monthStart(m.day) : m.day) === day);
    points.push((period === "ano" ? monthPoint : dayPoint)(day, sumOf(here, "ganho"), sumOf(here, "gasto")));
  }
  const categories = [...new Set(inside.flatMap((m) => m.category ?? []))]
    .map((category) => ({ category, total: sumOf(inside.filter((m) => m.category === category), "gasto") }))
    .sort((a, b) => b.total - a.total);
  return { points, earned: sumOf(inside, "ganho"), spent: sumOf(inside, "gasto"), categories };
}
