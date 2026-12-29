import { expect, it } from "vitest";
import { formatPercent, formatPrice, parseDaily, parseGecko, parsePtax, parseSelic, scale } from "@/lib/quotes";

it("lê o preço de agora e um ponto por dia", () => {
  const quote = parseDaily([
    { bid: "5.6775", pctChange: "-0.012324", timestamp: "1798566745" }, { bid: "5.6700", timestamp: "1798560000" }, { bid: "5.6782", timestamp: "1798498481" }, { bid: "x", timestamp: "1798400000" },
  ])!;
  expect(quote).toMatchObject({ price: 5.6775, change: -0.012324, series: [{ date: "2026-12-28", value: 5.6782 }, { date: "2026-12-29", value: 5.6775 }] });
  for (const bad of [null, {}, [], { status: 404 }, [{ bid: "0", timestamp: "1" }]]) expect(parseDaily(bad)).toBeNull();
});

it("lê as fontes de reserva", () => {
  expect(parsePtax([{ data: "28/12/2026", valor: "5.00" }, { data: "29/12/2026", valor: "5.50" }])).toMatchObject({ price: 5.5, change: expect.closeTo(10), series: [{ date: "2026-12-28", value: 5 }, { date: "2026-12-29", value: 5.5 }] });
  expect(parseGecko({ bitcoin: { brl: 271826, brl_24h_change: -1.5 } })).toMatchObject({ price: 271826, change: -1.5, series: [] });
  expect(parsePtax("erro")).toBeNull();
  expect(parseGecko({})).toBeNull();
  expect(parseSelic([{ data: "27/01/2027", valor: "13.75" }])).toBe(13.75);
});

it("a grade cobre todos os pontos com números redondos", () => {
  for (const values of [[5.61, 5.69], [240_000, 291_500], [5, 5], [272_105, 272_110]]) {
    const { low, high, ticks } = scale(values);
    expect(low).toBeLessThanOrEqual(Math.min(...values));
    expect(high).toBeGreaterThanOrEqual(Math.max(...values));
    expect(high).toBeGreaterThan(low);
    expect(ticks.length).toBeGreaterThan(1);
    expect(ticks.length).toBeLessThan(7);
  }
});

it("escreve como no Brasil", () => {
  expect(formatPrice(5.6821).replace(/\s/g, " ")).toBe("R$ 5,68");
  expect(formatPrice(272105.4).replace(/\s/g, " ")).toBe("R$ 272.105");
  expect(formatPercent(-1.587)).toBe("1,6%");
});
