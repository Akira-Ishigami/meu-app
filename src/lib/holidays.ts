import { addDays, weekday } from "./dates";

export type HolidayKind = "nacional" | "estadual" | "municipal" | "facultativo" | "data";
export type Holiday = { date: string; name: string; kind: HolidayKind };

export const HOLIDAY_LABEL: Record<HolidayKind, string> = {
  nacional: "Feriado nacional",
  estadual: "Feriado em Rondônia",
  municipal: "Feriado em Vilhena",
  facultativo: "Ponto facultativo",
  data: "Data comemorativa",
};

// Nacionais: Leis 662/1949, 6.802/1980, 9.093/1995 e 14.759/2023.
// Rondônia e Vilhena: calendário de feriados de 2026 do TRT da 14ª Região.
const FIXED: [day: string, name: string, kind: HolidayKind][] = [
  ["01-01", "Confraternização Universal", "nacional"],
  ["01-04", "Instalação do Estado de Rondônia", "estadual"],
  ["03-08", "Dia da Mulher", "data"],
  ["04-21", "Tiradentes", "nacional"],
  ["05-01", "Dia do Trabalho", "nacional"],
  ["05-24", "Nossa Senhora Auxiliadora", "municipal"],
  ["06-12", "Dia dos Namorados", "data"],
  ["09-07", "Independência do Brasil", "nacional"],
  ["10-12", "Nossa Senhora Aparecida e Dia das Crianças", "nacional"],
  ["10-15", "Dia dos Professores", "data"],
  ["10-28", "Dia do Servidor Público", "facultativo"],
  ["11-02", "Finados", "nacional"],
  ["11-15", "Proclamação da República", "nacional"],
  ["11-20", "Consciência Negra", "nacional"],
  ["11-23", "Aniversário de Vilhena", "municipal"],
  ["12-25", "Natal", "nacional"],
];

/** Domingo de Páscoa no calendário gregoriano (algoritmo de Meeus). */
export function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${year}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}

const secondSunday = (month: string) => addDays(`${month}-01`, ((7 - weekday(`${month}-01`)) % 7) + 7);

function holidaysOf(year: number): Holiday[] {
  const sunday = easter(year);
  return [
    ...FIXED.map(([day, name, kind]) => ({ date: `${year}-${day}`, name, kind })),
    { date: addDays(sunday, -48), name: "Segunda-feira de Carnaval", kind: "facultativo" as const },
    { date: addDays(sunday, -47), name: "Carnaval", kind: "facultativo" as const },
    { date: addDays(sunday, -46), name: "Quarta-feira de Cinzas", kind: "facultativo" as const },
    { date: addDays(sunday, -2), name: "Sexta-feira Santa", kind: "nacional" as const },
    { date: sunday, name: "Páscoa", kind: "data" as const },
    { date: addDays(sunday, 60), name: "Corpus Christi", kind: "facultativo" as const },
    { date: secondSunday(`${year}-05`), name: "Dia das Mães", kind: "data" as const },
    { date: secondSunday(`${year}-08`), name: "Dia dos Pais", kind: "data" as const },
  ];
}

/** Feriados e datas do período, em ordem. */
export function holidaysBetween(from: string, to: string): Holiday[] {
  const first = Number(from.slice(0, 4));
  return Array.from({ length: Number(to.slice(0, 4)) - first + 1 }, (_, i) => holidaysOf(first + i)).flat()
    .filter((h) => h.date >= from && h.date <= to).sort((a, b) => a.date.localeCompare(b.date));
}

export const isDayOff = (kind: HolidayKind) => kind === "nacional" || kind === "estadual" || kind === "municipal";

export const nextHoliday = (today: string) => holidaysBetween(today, addDays(today, 370)).find((h) => isDayOff(h.kind))!;
