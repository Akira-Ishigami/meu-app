import { describe, expect, it } from "vitest";
import { BOOKS, buildPlan } from "@/lib/bible";
import { addDays, diffDays, nowLocal } from "@/lib/dates";
import { nextOccurrence, occursOn, type Rule } from "@/lib/recurrence";
import { escapeLike, normalizeSearch, parseTags } from "@/lib/text";

const rule = (r: Partial<Rule>): Rule => ({
  frequency: "diaria", weekdays: [], month_day: null, time: "07:00:00",
  start_date: "2027-01-01", end_date: null, ...r,
});

describe("fuso de Porto Velho", () => {
  it("vira o dia às 04:00 UTC", () => {
    expect(nowLocal(new Date("2027-01-02T03:59:00Z"))).toEqual({ date: "2027-01-01", time: "23:59" });
    expect(nowLocal(new Date("2027-01-02T04:00:00Z"))).toEqual({ date: "2027-01-02", time: "00:00" });
  });
  it("soma dias atravessando ano e fevereiro", () => {
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(diffDays("2027-01-01", "2028-01-01")).toBe(365);
  });
});

describe("recorrência", () => {
  it("único só toca na data", () => {
    const r = rule({ frequency: "unica" });
    expect(occursOn(r, "2027-01-01")).toBe(true);
    expect(occursOn(r, "2027-01-02")).toBe(false);
    expect(nextOccurrence(r, { date: "2027-01-01", time: "07:01" })).toBeNull();
  });
  it("diário passa para amanhã depois do horário e respeita início e fim", () => {
    const r = rule({ end_date: "2027-01-03" });
    expect(nextOccurrence(r, { date: "2026-12-20", time: "10:00" })).toBe("2027-01-01");
    expect(nextOccurrence(r, { date: "2027-01-01", time: "07:00" })).toBe("2027-01-01");
    expect(nextOccurrence(r, { date: "2027-01-01", time: "07:01" })).toBe("2027-01-02");
    expect(nextOccurrence(r, { date: "2027-01-03", time: "08:00" })).toBeNull();
  });
  it("semanal toca nos dias escolhidos", () => {
    const r = rule({ frequency: "semanal", weekdays: [1, 5] }); // 2027-01-01 é sexta
    expect(nextOccurrence(r, { date: "2027-01-01", time: "08:00" })).toBe("2027-01-04");
  });
  it("mensal no dia 31 usa o último dia do mês curto", () => {
    const r = rule({ frequency: "mensal", month_day: 31 });
    expect(occursOn(r, "2027-02-28")).toBe(true);
    expect(occursOn(r, "2028-02-28")).toBe(false);
    expect(occursOn(r, "2028-02-29")).toBe(true);
    expect(occursOn(r, "2027-03-30")).toBe(false);
    expect(nextOccurrence(r, { date: "2027-01-31", time: "08:00" })).toBe("2027-02-28");
  });
});

describe("plano de leitura", () => {
  it("tem 66 livros e 1189 capítulos", () => {
    expect(BOOKS).toHaveLength(66);
    expect(BOOKS.reduce((n, [, c]) => n + c, 0)).toBe(1189);
  });
  it.each([["biblia_1_ano", 365, 1189], ["nt_90_dias", 90, 260]] as const)(
    "%s cobre todos os capítulos sem dia vazio", (key, days, total) => {
      const plan = buildPlan(key);
      expect(plan).toHaveLength(days);
      expect(plan.every(Boolean)).toBe(true);
      const count = plan.flatMap((p) => p.split("; ")).reduce((n, ref) => {
        const [from, to = from] = ref.split(" ").at(-1)!.split("-").map(Number);
        return n + to - from + 1;
      }, 0);
      expect(count).toBe(total);
      expect(plan.at(-1)).toMatch(/Apocalipse .*22$/);
    });
});

it("normaliza busca e etiquetas", () => {
  expect(normalizeSearch(" Reunião AÇÃO ")).toBe("reuniao acao");
  expect(escapeLike("100%_a")).toBe("100\\%\\_a");
  expect(parseTags("casa, #casa, , trabalho")).toEqual(["casa", "trabalho"]);
});
