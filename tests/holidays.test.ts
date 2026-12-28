import { expect, it } from "vitest";
import { easter, holidaysBetween, nextHoliday } from "@/lib/holidays";

it("calcula a Páscoa e as datas que dependem dela", () => {
  expect([2024, 2025, 2026, 2027, 2038].map(easter)).toEqual(["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2038-04-25"]);
  const names = (date: string) => holidaysBetween(date, date).map((h) => h.name);
  // Conferido com o calendário do CNJ para 2027.
  expect(names("2027-02-09")).toEqual(["Carnaval"]);
  expect(names("2027-03-26")).toEqual(["Sexta-feira Santa"]);
  expect(names("2027-05-27")).toEqual(["Corpus Christi"]);
});

it("acha o segundo domingo, inclusive quando o mês começa no domingo", () => {
  const day = (year: number, name: string) => holidaysBetween(`${year}-01-01`, `${year}-12-31`).find((h) => h.name === name)?.date;
  expect(day(2026, "Dia das Mães")).toBe("2026-05-10");
  expect(day(2027, "Dia dos Pais")).toBe("2027-08-08");
  expect(day(2021, "Dia dos Pais")).toBe("2021-08-08");
});

it("junta a virada do ano e pula data comemorativa no próximo feriado", () => {
  expect(holidaysBetween("2026-12-20", "2027-01-10").map((h) => h.date)).toEqual(["2026-12-25", "2027-01-01", "2027-01-04"]);
  expect(nextHoliday("2026-12-28").name).toBe("Confraternização Universal");
  expect(nextHoliday("2027-06-01").name).toBe("Independência do Brasil");
});
