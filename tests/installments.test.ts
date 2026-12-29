import { expect, it } from "vitest";
import { buildInstallments, groupIds, installmentDate, installmentName, readInstallment, shiftId, splitTotal } from "@/lib/installments";

const id = "00000000-0000-4000-8000-0000000000fe";

it("divide sem perder centavo", () => {
  expect(splitTotal(10000, 3)).toEqual([3334, 3333, 3333]);
  for (const [total, n] of [[34990, 10], [100, 24], [99999, 7]]) expect(splitTotal(total, n).reduce((a, b) => a + b)).toBe(total);
});

it("cai no mesmo dia dos meses seguintes, sem pular mês curto", () => {
  expect([0, 1, 2, 3].map((n) => installmentDate("2026-12-31", n))).toEqual(["2026-12-31", "2027-01-31", "2027-02-28", "2027-03-31"]);
});

it("vai e volta entre as parcelas pelo id", () => {
  expect(shiftId(id, 3)).toBe("00000000-0000-4000-8000-000000000001");
  expect(shiftId(shiftId(id, 9), -9)).toBe(id);
  expect(new Set(groupIds(id)).size).toBe(24);
});

it("lê a parcela no nome e não confunde com outros números", () => {
  expect(readInstallment(installmentName("Loja (centro)", 3, 10))).toEqual({ name: "Loja (centro)", at: 3, of: 10 });
  for (const text of ["Loja", "Loja 3/10", "Loja (11/10)", "Loja (1/1)", "(1/2)", "Aula (1/99)"]) expect(readInstallment(text)).toBeNull();
  expect(installmentName("a".repeat(200), 10, 10)).toHaveLength(200);
  expect(buildInstallments({ id, name: "Tênis", total: 35000, date: "2026-12-29" }, 10)[9]).toEqual({ id: shiftId(id, 9), description: "Tênis (10/10)", amount_cents: 3500, spent_on: "2027-09-29" });
});
