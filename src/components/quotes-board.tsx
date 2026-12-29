"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { addDays, formatShort, formatTimestamp } from "@/lib/dates";
import { parseMoney } from "@/lib/money";
import { formatPercent, formatPrice, scale, type Point, type Quote } from "@/lib/quotes";

type Coin = "usd" | "btc";
const NAME = { usd: "Dólar", btc: "Bitcoin" } as const;
const PERIODS = [7, 30, 90] as const;
const HEIGHT = 220;
const PAD = { top: 12, right: 14, bottom: 26, left: 54 };

function Change({ value }: { value: number | null }) {
  if (value === null) return null;
  const flat = Math.abs(value) < 0.05;
  return <span className="text-sm text-soft tabular-nums">{flat ? "Estável no dia" : `${value > 0 ? "▲ Subiu" : "▼ Caiu"} ${formatPercent(value)} no dia`}</span>;
}

const axis = (value: number, step: number) => (value >= 1000 ? `${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: step < 1000 ? 1 : 0 })} mil` : value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: step < 0.01 ? 3 : 2 }));

function LineChart({ points, name }: { points: Point[]; name: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const { low, high, ticks } = scale(points.map((p) => p.value));
  const step = ticks[1] - ticks[0];
  const base = HEIGHT - PAD.bottom;
  const x = (i: number) => PAD.left + ((width - PAD.left - PAD.right) * i) / (points.length - 1);
  const y = (v: number) => base - ((v - low) / (high - low)) * (base - PAD.top);
  const at = Math.min(active ?? points.length - 1, points.length - 1);
  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const share = (event.clientX - event.currentTarget.getBoundingClientRect().left - PAD.left) / (width - PAD.left - PAD.right);
    setActive(Math.min(Math.max(Math.round(share * (points.length - 1)), 0), points.length - 1));
  };
  const keys = (event: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    setActive(Math.min(Math.max(at + move, 0), points.length - 1));
  };
  return (
    <div ref={box}>
      <p className="mb-1 text-sm text-soft tabular-nums" aria-live="polite">{formatShort(points[at].date)}: <span className="font-medium text-ink">{formatPrice(points[at].value)}</span></p>
      <svg width={width} height={HEIGHT} role="img" aria-label={`Preço do ${name} por dia`} tabIndex={0} className="block touch-pan-y"
        onPointerDown={pick} onPointerMove={pick} onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)} onBlur={() => setActive(null)} onKeyDown={keys}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="stroke-line" />
            <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" className="fill-soft text-xs tabular-nums">{axis(t, step)}</text>
          </g>
        ))}
        {[0, Math.floor((points.length - 1) / 2), points.length - 1].map((i, n) => <text key={n} x={x(i)} y={HEIGHT - 6} textAnchor={n === 0 ? "start" : n === 1 ? "middle" : "end"} className="fill-soft text-xs">{formatShort(points[i].date)}</text>)}
        <line x1={x(at)} x2={x(at)} y1={PAD.top} y2={base} strokeDasharray={active === null ? "2 4" : undefined} className="stroke-soft" />
        <path d={points.map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p.value)}`).join("")} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className="stroke-accent" />
        <circle cx={x(at)} cy={y(points[at].value)} r="5" strokeWidth="2" className="fill-accent stroke-surface" />
      </svg>
      <details className="mt-1 text-sm">
        <summary className="inline-flex min-h-10 items-center text-soft hover:text-ink">Ver os números</summary>
        <table className="w-full tabular-nums"><tbody>{points.toReversed().map((p) => <tr key={p.date} className="border-t border-line"><td className="py-1.5">{formatShort(p.date)}</td><td className="text-right">{formatPrice(p.value)}</td></tr>)}</tbody></table>
      </details>
    </div>
  );
}

const amount = (value: number, digits: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: digits });

export function QuotesBoard({ usd, btc, today }: { usd: Quote | null; btc: Quote | null; today: string }) {
  const quotes = { usd, btc };
  const [coin, setCoin] = useState<Coin>(usd ? "usd" : "btc");
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const [text, setText] = useState("100");
  const quote = quotes[coin];
  const points = quote?.series.filter((p) => p.date >= addDays(today, -days)) ?? [];
  const values = points.map((p) => p.value);
  const cents = parseMoney(text);
  return (
    <>
      <div role="group" aria-label="Moeda" className="mt-5 grid grid-cols-2 gap-3">
        {(["usd", "btc"] as const).map((key) => (
          <button key={key} type="button" aria-pressed={coin === key} disabled={!quotes[key]} onClick={() => setCoin(key)}
            className={`press min-w-0 rounded-2xl border bg-surface p-4 text-left max-[22rem]:p-3 ${coin === key ? "border-accent" : "border-transparent"}`}>
            <span className="block text-soft">{NAME[key]}</span>
            <span className="mt-1 block font-display text-[clamp(1.125rem,6.2vw,1.875rem)] font-semibold tracking-tight tabular-nums">{quotes[key] ? formatPrice(quotes[key].price) : "Sem preço"}</span>
            {quotes[key] ? <Change value={quotes[key].change} /> : <span className="text-sm text-soft">A fonte não respondeu</span>}
          </button>
        ))}
      </div>
      {quote && (
        <section className="mt-3 rounded-2xl bg-surface p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 className="font-display text-lg font-semibold">{NAME[coin]}</h2>
            {quote.series.length > 1 && (
              <div role="group" aria-label="Período" className="flex gap-1">
                {PERIODS.map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)} className={`press min-h-10 rounded-lg px-3 text-sm whitespace-nowrap ${days === n ? "bg-raised text-ink" : "text-soft"}`}>{n} dias</button>)}
              </div>
            )}
          </div>
          {points.length > 1 ? (
            <>
              <LineChart key={`${coin}${days}`} points={points} name={NAME[coin]} />
              <p className="mt-2 text-sm text-soft">Em {days} dias, foi de {formatPrice(Math.min(...values))} a {formatPrice(Math.max(...values))}. Isso conta o que já passou, não o que vem.</p>
            </>
          ) : <p className="text-soft">O histórico não chegou agora. O preço acima vale.</p>}
          <p className="mt-2 text-sm text-soft">Fonte: {quote.source}, {formatTimestamp(quote.at)}. Bancos e corretoras cobram um pouco mais que isso.</p>
        </section>
      )}
      {(usd || btc) && (
        <section className="mt-3 rounded-2xl bg-surface p-4">
          <label className="grid gap-1.5 text-sm text-soft">Quanto dá em reais<input value={text} onChange={(e) => setText(e.target.value)} inputMode="decimal" placeholder="100,00" /></label>
          <p className="mt-3 tabular-nums" aria-live="polite">
            {cents ? [usd && `US$ ${amount(cents / 100 / usd.price, 2)}`, btc && `${amount(cents / 100 / btc.price, 8)} bitcoin`].filter(Boolean).join(" ou ") : "Digite um valor, como 100 ou 250,50."}
          </p>
          {btc && <p className="mt-1 text-sm text-soft">Não precisa comprar um bitcoin inteiro: dá para comprar um pedacinho.</p>}
        </section>
      )}
    </>
  );
}
