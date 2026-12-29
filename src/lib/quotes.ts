import { nowLocal } from "./dates";

export type Point = { date: string; value: number };
/** `change` é a variação do dia em %, quando a fonte informa. `at` é quando o preço foi lido lá. */
export type Quote = { price: number; change: number | null; at: string; source: string; series: Point[] };

const num = (value: unknown) => { const n = typeof value === "string" || typeof value === "number" ? Number(value) : NaN; return Number.isFinite(n) && n > 0 ? n : null; };
type Row = Record<string, unknown>;
const rows = (data: unknown): Row[] => (Array.isArray(data) ? data.filter((r): r is Row => typeof r === "object" && r !== null) : []);

/** AwesomeAPI, preços por dia: o primeiro é o mais novo, que traz o preço de agora. */
export function parseDaily(data: unknown): Quote | null {
  const list = rows(data).flatMap((r) => {
    const [value, seconds] = [num(r.bid), num(r.timestamp)];
    return value && seconds ? [{ value, seconds, change: r.pctChange }] : [];
  }).sort((a, b) => b.seconds - a.seconds);
  if (!list.length) return null;
  const days = new Map<string, number>();
  for (const { value, seconds } of list) {
    const { date } = nowLocal(new Date(seconds * 1000));
    if (!days.has(date)) days.set(date, value);
  }
  const change = Number(list[0].change);
  return {
    price: list[0].value, change: list[0].change !== undefined && Number.isFinite(change) ? change : null, at: new Date(list[0].seconds * 1000).toISOString(), source: "AwesomeAPI",
    series: [...days].map(([date, value]) => ({ date, value })).reverse(),
  };
}

/** Banco Central (série 1): dólar oficial de cada dia útil. Reserva para quando a primeira fonte falha. */
export function parsePtax(data: unknown): Quote | null {
  const series = rows(data).flatMap((r) => {
    const value = num(r.valor);
    const day = typeof r.data === "string" ? r.data.match(/^(\d\d)\/(\d\d)\/(\d{4})$/) : null;
    return value && day ? [{ date: `${day[3]}-${day[2]}-${day[1]}`, value }] : [];
  });
  const last = series.at(-1);
  if (!last) return null;
  const before = series.at(-2);
  return { price: last.value, change: before ? (last.value / before.value - 1) * 100 : null, at: `${last.date}T17:00:00.000Z`, source: "Banco Central", series };
}

/** CoinGecko: reserva do bitcoin, só com o preço de agora. */
export function parseGecko(data: unknown, now = Date.now()): Quote | null {
  const coin = (data as { bitcoin?: Row } | null)?.bitcoin;
  const price = num(coin?.brl);
  const change = coin?.brl_24h_change;
  return price ? { price, change: typeof change === "number" ? change : null, at: new Date(now).toISOString(), source: "CoinGecko", series: [] } : null;
}
export const parseSelic = (data: unknown) => num(rows(data).at(-1)?.valor);

/** "5,68" ou "272.105": centavos só quando fazem diferença. */
export const formatPrice = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", ...(value >= 1000 && { maximumFractionDigits: 0 }) });
export const formatPercent = (value: number) => `${Math.abs(value).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

/** Linhas de grade em números redondos que cobrem todos os pontos. */
export function scale(values: number[]): { low: number; high: number; ticks: number[] } {
  const [min, max] = [Math.min(...values), Math.max(...values)];
  const rough = Math.max((max - min) / 3, max * 0.001);
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * unit).find((n) => n >= rough)!;
  const from = Math.floor(min / step + 1e-9);
  const to = Math.max(Math.ceil(max / step - 1e-9), from + 1);
  const ticks = Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toPrecision(12)));
  return { low: ticks[0], high: ticks.at(-1)!, ticks };
}
