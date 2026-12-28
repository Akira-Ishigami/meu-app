import { normalizeSearch } from "./text";

/** Título dos lembretes de água. É por ele que o app reconhece cada copo. */
export const WATER = "Beber água";
export const isWater = (title: string) => normalizeSearch(title) === normalizeSearch(WATER);
export const CUPS = [200, 250, 300, 400, 500];
export const WATER_DEFAULT = { wake: "07:00", sleep: "22:30", goal: 2000, cup: 250 };

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
/** Menos que isso entre um copo e outro é água demais de uma vez. */
const MIN_GAP = 45;

/** Conta comum de 35 ml por quilo, sem sair da faixa habitual de um adulto saudável. */
export const goalFor = (weight: number) => Math.min(3500, Math.max(1500, Math.round((weight * 35) / 100) * 100));

/** Espalha os copos do acordar até uma hora e meia antes de dormir. Nulo se ficarem perto demais. */
export function waterTimes({ wake, sleep, goal, cup }: typeof WATER_DEFAULT): string[] | null {
  const cups = Math.ceil(goal / cup);
  const from = toMinutes(wake);
  // Quem dorme depois da meia-noite para de beber às 22:30 do mesmo dia.
  const night = toMinutes(sleep);
  const to = Math.min((night <= from ? night + 1440 : night) - 90, 22 * 60 + 30);
  if (cups < 2 || (to - from) / (cups - 1) < MIN_GAP) return null;
  return Array.from({ length: cups }, (_, i) => toTime(Math.round((from + ((to - from) * i) / (cups - 1)) / 5) * 5));
}

/** O tamanho do copo fica escrito nos detalhes do lembrete. */
export const cupDetails = (cup: number) => `Copo de ${cup} ml`;
export const cupOf = (details: string) => Number(details.match(/(\d{2,4}) ml/)?.[1] ?? WATER_DEFAULT.cup);
export const liters = (ml: number) => `${(ml / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} L`;
