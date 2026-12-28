import type { SupabaseClient } from "@supabase/supabase-js";
import { monthEnd, monthStart, previousMonth, summarize, type Bill, type Category, type Expense, type Income, type MonthTotal } from "./finance";
import { unwrap } from "./supabase/unwrap";

const HISTORY_MONTHS = 6;

/** Tudo que a tela de gastos e o assistente precisam saber sobre um mês. */
export async function loadFinance(supabase: SupabaseClient, date: string, today: string) {
  const month = monthStart(date);
  const from = Array.from({ length: HISTORY_MONTHS - 1 }).reduce<string>((m) => previousMonth(m), month);
  const [expenseResult, billResult, paymentResult, limitResult, settingResult, incomeResult, historyResult] = await Promise.all([
    supabase.from("expenses").select("id, description, amount_cents, category, method, spent_on, photo_id")
      .is("archived_at", null).gte("spent_on", previousMonth(month)).lte("spent_on", monthEnd(month))
      .order("spent_on", { ascending: false }).order("created_at", { ascending: false }).returns<Expense[]>(),
    supabase.from("bills").select("id, name, amount_cents, due_day, category").is("archived_at", null).order("due_day").returns<Bill[]>(),
    supabase.from("bill_payments").select("bill_id").eq("month", month).not("paid_at", "is", null),
    supabase.from("category_limits").select("category, limit_cents"),
    supabase.from("finance_settings").select("monthly_income_cents").maybeSingle(),
    supabase.from("incomes").select("id, description, amount_cents, received_on")
      .is("archived_at", null).gte("received_on", month).lte("received_on", monthEnd(month))
      .order("received_on", { ascending: false }).order("created_at", { ascending: false }).returns<Income[]>(),
    supabase.rpc("month_totals", { p_from: from, p_to: month }),
  ]);
  const all = unwrap(expenseResult) ?? [];
  const paid = new Set((unwrap(paymentResult) ?? []).map((p) => p.bill_id));
  const bills = (unwrap(billResult) ?? []).map((b) => ({ ...b, paid: paid.has(b.id) }));
  const limits: Partial<Record<Category, number | null>> = Object.fromEntries(
    (unwrap(limitResult) ?? []).map((l) => [l.category, l.limit_cents]),
  );
  const income: number | null = unwrap(settingResult)?.monthly_income_cents ?? null;
  const incomes = unwrap(incomeResult) ?? [];
  return {
    month,
    incomes,
    history: (unwrap(historyResult) ?? []) as MonthTotal[],
    expenses: all.filter((e) => e.spent_on >= month),
    bills,
    limits,
    income,
    summary: summarize({ month, today, expenses: all, bills, limits, income, incomes }),
  };
}
