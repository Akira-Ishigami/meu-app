import { addDays, daysInMonth } from "./dates";
import { formatMoney } from "./money";

export const CATEGORY_LABEL = {
  mercado: "Mercado",
  alimentacao: "Comer fora",
  transporte: "Transporte",
  moradia: "Moradia",
  contas: "Contas",
  saude: "Saúde",
  lazer: "Lazer",
  compras: "Compras",
  educacao: "Educação",
  outros: "Outros",
} as const;
export type Category = keyof typeof CATEGORY_LABEL;
export const CATEGORIES = Object.keys(CATEGORY_LABEL) as [Category, ...Category[]];

export const METHOD_LABEL = { pix: "Pix", debito: "Débito", credito: "Crédito", dinheiro: "Dinheiro" } as const;
export type Method = keyof typeof METHOD_LABEL;
export const METHODS = Object.keys(METHOD_LABEL) as [Method, ...Method[]];

export type Expense = {
  id: string;
  description: string;
  amount_cents: number;
  category: Category;
  method: Method;
  spent_on: string;
  photo_id: string | null;
};
export type Income = { id: string; description: string; amount_cents: number; received_on: string };
export type MonthTotal = { month: string; earned: number; spent: number };
export type Bill = { id: string; name: string; amount_cents: number; due_day: number; category: Category };

export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
export const monthEnd = (date: string) => `${date.slice(0, 7)}-${daysInMonth(date)}`;
export const previousMonth = (date: string) => monthStart(addDays(monthStart(date), -1));
export const nextMonth = (date: string) => addDays(monthEnd(date), 1);

/** Vencimento no mês; dia 31 cai no último dia dos meses curtos. */
export const dueDate = (bill: Pick<Bill, "due_day">, month: string) =>
  `${month.slice(0, 7)}-${String(Math.min(bill.due_day, daysInMonth(month))).padStart(2, "0")}`;

const sum = (items: { amount_cents: number }[]) => items.reduce((n, i) => n + i.amount_cents, 0);

export type Summary = {
  total: number;
  /** Gasto do mês anterior até o mesmo dia, para comparar períodos iguais. */
  previousToDate: number;
  byCategory: { category: Category; total: number; limit: number | null; previous: number }[];
  billsPending: number;
  /** Renda mensal prevista. */
  income: number | null;
  /** Ganhos já recebidos no mês. */
  earned: number;
  /** Recebido menos gasto, só com o que já aconteceu. */
  balance: number;
  /** Renda do mês (a prevista ou a recebida, o que for maior) menos o já gasto e as contas ainda a pagar. */
  available: number | null;
  daysLeft: number;
};

export function summarize(input: {
  month: string;
  today: string;
  expenses: Expense[];
  bills: (Bill & { paid: boolean })[];
  limits: Partial<Record<Category, number | null>>;
  income: number | null;
  incomes: Income[];
}): Summary {
  const { month, today, expenses, bills, limits, income } = input;
  const earned = sum(input.incomes);
  const start = monthStart(month);
  const end = monthEnd(month);
  const isCurrent = start === monthStart(today);
  const current = expenses.filter((e) => e.spent_on >= start && e.spent_on <= end);
  const previousStart = previousMonth(month);
  const cutoffDay = isCurrent ? today.slice(8) : "31";
  const previous = expenses.filter(
    (e) => e.spent_on >= previousStart && e.spent_on < start && e.spent_on.slice(8) <= cutoffDay,
  );
  const total = sum(current);
  const billsPending = sum(bills.filter((b) => !b.paid));
  const byCategory = CATEGORIES.map((category) => ({
    category,
    total: sum(current.filter((e) => e.category === category)),
    previous: sum(previous.filter((e) => e.category === category)),
    limit: limits[category] ?? null,
  }))
    .filter((c) => c.total || c.limit)
    .sort((a, b) => b.total - a.total);
  return {
    total,
    previousToDate: sum(previous),
    byCategory,
    billsPending,
    income,
    earned,
    balance: earned - total,
    available: income === null && !earned ? null : Math.max(income ?? 0, earned) - total - billsPending,
    daysLeft: isCurrent ? daysInMonth(today) - Number(today.slice(8)) + 1 : 0,
  };
}

/** Dicas calculadas pelos próprios números, sem depender do Claude. */
export function insights(s: Summary): string[] {
  const tips: string[] = [];
  for (const c of s.byCategory) {
    if (!c.limit) continue;
    const label = CATEGORY_LABEL[c.category];
    if (c.total > c.limit) tips.push(`${label} passou ${formatMoney(c.total - c.limit)} do limite.`);
    else if (c.total >= c.limit * 0.8)
      tips.push(`${label} já usou ${Math.floor((c.total / c.limit) * 100)}% do limite. Restam ${formatMoney(c.limit - c.total)}.`);
  }
  if (s.earned > 0 && s.balance < 0) tips.push(`Você já gastou ${formatMoney(-s.balance)} a mais do que recebeu neste mês.`);
  if (s.available !== null && s.available < 0)
    tips.push(`Gastos e contas do mês passam da sua renda em ${formatMoney(-s.available)}.`);
  else if (s.available !== null && s.daysLeft > 0)
    tips.push(`Dá para gastar até ${formatMoney(Math.floor(s.available / s.daysLeft))} por dia até o fim do mês, já separando as contas a pagar.`);
  if (s.daysLeft > 0) {
    const rise = s.byCategory
      .filter((c) => c.previous > 0 && c.total - c.previous >= 5000 && c.total >= c.previous * 1.3)
      .sort((a, b) => b.total - b.previous - (a.total - a.previous))[0];
    if (rise)
      tips.push(`${CATEGORY_LABEL[rise.category]} está ${formatMoney(rise.total - rise.previous)} acima do mesmo período do mês passado.`);
  }
  return tips;
}
