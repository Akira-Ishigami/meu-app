import { expect, it } from "vitest";
import { exampleMoves, exampleTotals, filterMoves } from "@/lib/moves";
import { periodLabel, periodRange, shiftPeriod } from "@/lib/period";

it("calcula o começo, o fim e os vizinhos de cada período", () => {
  expect(periodRange("semana", "2026-12-28")).toEqual({ from: "2026-12-27", to: "2027-01-02" });
  expect(periodRange("mes", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  expect(periodRange("ano", "2026-12-28")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  expect([shiftPeriod("dia", "2027-01-01", -1), shiftPeriod("semana", "2026-12-28", 1), shiftPeriod("mes", "2026-12-28", 1), shiftPeriod("ano", "2026-12-28", -1)])
    .toEqual(["2026-12-31", "2027-01-04", "2027-01-01", "2025-01-01"]);
  expect(periodLabel("semana", "2026-12-28", "2026-12-28")).toBe("27 dez a 2 jan");
});

it("monta um exemplo coerente, sem datas futuras", () => {
  const moves = exampleMoves("2026-12-28");
  expect(moves).toEqual(exampleMoves("2026-12-28"));
  expect(moves.every((m) => m.day <= "2026-12-28")).toBe(true);
  for (const period of ["dia", "semana", "mes", "ano"] as const) {
    const { from, to } = periodRange(period, "2026-12-28");
    const totals = exampleTotals(moves, period, "2026-12-28");
    const list = filterMoves(moves, { from, to, text: "", kind: "tudo", category: null });
    expect([totals.earned, totals.spent]).toEqual([list.earned, list.spent]);
    expect(totals.points.reduce((n, p) => n + p.spent, 0)).toBe(totals.spent);
    expect(totals.categories.reduce((n, c) => n + c.total, 0)).toBe(totals.spent);
  }
  expect(exampleTotals(moves, "ano", "2026-12-28").points).toHaveLength(12);
});
