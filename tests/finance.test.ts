import { expect, it } from "vitest";
import { eventOccursOn } from "@/lib/agenda";
import { dueDate, insights, nextMonth, previousMonth, summarize, type Expense } from "@/lib/finance";
import { moneyInput, parseMoney } from "@/lib/money";

it("lê valores escritos em português", () => {
  expect(["1.234,56", "R$ 12,5", "12.50", "1.500", "80", "0,05"].map(parseMoney)).toEqual([123456, 1250, 1250, 150000, 8000, 5]);
  expect(["", "0", "-5", "abc", "1,234"].map(parseMoney)).toEqual([null, null, null, null, null]);
  expect(moneyInput(123456)).toBe("1234,56");
});

it("navega entre meses e ajusta vencimento", () => {
  expect(previousMonth("2027-01-15")).toBe("2026-12-01");
  expect(nextMonth("2026-12-31")).toBe("2027-01-01");
  expect(dueDate({ due_day: 31 }, "2027-02-10")).toBe("2027-02-28");
  expect(dueDate({ due_day: 5 }, "2027-02-10")).toBe("2027-02-05");
});

const expense = (spent_on: string, amount_cents: number, category: Expense["category"]): Expense =>
  ({ id: spent_on, description: "x", amount_cents, category, method: "pix", spent_on, photo_id: null });

it("resume o mês comparando com o mesmo período do anterior", () => {
  const s = summarize({
    month: "2027-01-01", today: "2027-01-10", income: 300000, incomes: [],
    expenses: [expense("2027-01-05", 45000, "mercado"), expense("2027-01-08", 20000, "lazer"),
      expense("2026-12-09", 10000, "mercado"), expense("2026-12-25", 99999, "mercado")],
    bills: [{ id: "1", name: "Luz", amount_cents: 15000, due_day: 20, category: "contas", paid: false },
      { id: "2", name: "Net", amount_cents: 9000, due_day: 5, category: "contas", paid: true }],
    limits: { mercado: 40000, lazer: 22000 },
  });
  expect(s).toMatchObject({ total: 65000, previousToDate: 10000, billsPending: 15000, available: 220000, daysLeft: 22 });
  const tips = insights(s).join(" ").replace(/\u00a0/g, " ");
  expect(tips).toContain("Mercado passou R$ 50,00");
  expect(tips).toContain("Lazer já usou 90%");
  expect(tips).toContain("R$ 100,00 por dia");
  expect(tips).toContain("Mercado está R$ 350,00 acima");
});

it("cruza ganhos e gastos", () => {
  const incomes = [{ id: "1", description: "Salário", amount_cents: 50000, received_on: "2027-01-02" }];
  const expenses = [expense("2027-01-01", 10000, "lazer"), expense("2027-01-03", 45000, "mercado")];
  const s = summarize({ month: "2027-01-01", today: "2027-01-03", income: null, incomes, expenses, bills: [], limits: {} });
  expect(s).toMatchObject({ earned: 50000, balance: -5000, available: -5000 });
  expect(insights(s)[0]).toContain("a mais do que recebeu");
});

it("repete compromissos", () => {
  const birthday = { event_date: "2024-02-29", repeat: "anual" as const };
  expect(eventOccursOn(birthday, "2027-02-28")).toBe(true);
  expect(eventOccursOn(birthday, "2028-02-28")).toBe(false);
  expect(eventOccursOn(birthday, "2028-02-29")).toBe(true);
  expect(eventOccursOn({ event_date: "2027-01-01", repeat: "semanal" }, "2027-01-08")).toBe(true);
  expect(eventOccursOn({ event_date: "2027-01-01", repeat: "nenhuma" }, "2027-01-08")).toBe(false);
});
