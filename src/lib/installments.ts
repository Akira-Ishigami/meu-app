import { addDays, daysInMonth } from "./dates";
import { monthStart, nextMonth } from "./finance";

/**
 * Compra parcelada: um gasto por mês, com "(3/10)" no fim do nome. Assim toda soma do app já conta só a parcela do mês.
 * O id de cada parcela sai do id da primeira, então repetir o mesmo envio não duplica nada.
 */
export const MAX_INSTALLMENTS = 24;

export type Installment = { name: string; at: number; of: number };
export function readInstallment(description: string): Installment | null {
  const match = description.match(/^(.+) \((\d{1,2})\/(\d{1,2})\)$/);
  if (!match) return null;
  const [at, of] = [Number(match[2]), Number(match[3])];
  return at >= 1 && of >= 2 && at <= of && of <= MAX_INSTALLMENTS ? { name: match[1], at, of } : null;
}

export const installmentName = (name: string, at: number, of: number) => {
  const end = ` (${at}/${of})`;
  return of > 1 ? name.slice(0, 200 - end.length).trimEnd() + end : name;
};

/** Anda `steps` parcelas a partir de um id: só o último byte muda. */
export const shiftId = (id: string, steps: number) =>
  id.slice(0, -2) + ((((parseInt(id.slice(-2), 16) + steps) % 256) + 256) % 256).toString(16).padStart(2, "0");
/** Os ids de todas as parcelas possíveis de uma compra. */
export const groupIds = (first: string) => Array.from({ length: MAX_INSTALLMENTS }, (_, i) => shiftId(first, i));

/** Mesmo dia nos meses seguintes. Dia 31 cai no último dia do mês mais curto. */
export function installmentDate(first: string, steps: number): string {
  let month = monthStart(first);
  for (let i = 0; i < steps; i++) month = nextMonth(month);
  return addDays(month, Math.min(Number(first.slice(8)), daysInMonth(month)) - 1);
}

/** Divide o total. Os centavos que sobram vão na primeira. */
export function splitTotal(total: number, count: number): number[] {
  const each = Math.floor(total / count);
  return Array.from({ length: count }, (_, i) => (i ? each : total - each * (count - 1)));
}

export function buildInstallments(first: { id: string; name: string; total: number; date: string }, count: number) {
  return splitTotal(first.total, count).map((amount_cents, i) => ({
    id: shiftId(first.id, i), description: installmentName(first.name, i + 1, count), amount_cents, spent_on: installmentDate(first.date, i),
  }));
}
