"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { formatMoney } from "@/lib/money";
import type { Point } from "@/lib/period";
import { Secret, useMoneyShown } from "./year-income";

const HEIGHT = 280;
const PAD = { top: 14, right: 10, bottom: 28, left: 50 };

function niceMax(value: number) {
  const step = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 10].map((n) => n * step).find((n) => n >= value)!;
}

const compact = (cents: number) => {
  const value = cents / 100;
  const text = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  return value >= 1000 ? `${text(value / 1000)} mil` : text(value);
};

/** Base comum dos dois gráficos: eixo, seleção por toque, mouse ou setas, e tabela com os números. */
function Plot({ points, total, slots, title, empty, children }: {
  points: Point[];
  /** O que aparece em cima quando nenhum ponto está escolhido. */
  total: Omit<Point, "tick">;
  /** Total de posições no eixo; o mês em andamento tem dias ainda sem dado. */
  slots: number;
  title: string;
  /** Sem lançamentos, mostra só a grade e este recado por cima, sem inventar valores. */
  empty?: ReactNode;
  children: (g: { x: (i: number) => number; y: (v: number) => number; band: number; active: number | null; base: number }) => ReactNode;
}) {
  const covered = !useMoneyShown();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const max = niceMax(Math.max(100, ...points.flatMap((p) => [p.earned, p.spent])));
  const band = (width - PAD.left - PAD.right) / slots;
  const base = HEIGHT - PAD.bottom;
  const x = (i: number) => PAD.left + band * (i + 0.5);
  const y = (v: number) => base - (v / max) * (base - PAD.top);
  const point = active === null ? total : points[active];
  const balance = point.earned - point.spent;

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const i = Math.floor((event.clientX - event.currentTarget.getBoundingClientRect().left - PAD.left) / band);
    setActive(Math.min(Math.max(i, 0), points.length - 1));
  };
  const keys = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((i) => Math.min(Math.max((i ?? points.length - 1) + (i === null ? 0 : step), 0), points.length - 1));
  };

  return (
    <div ref={box} className="relative">
      {!empty && (
        <div className="mb-2 tabular-nums" aria-live="polite">
          <p className="text-sm text-soft first-letter:uppercase">{point.label}</p>
          <dl className="mt-1 flex flex-wrap justify-between gap-x-3 gap-y-1">
            {([["Ganhos", point.earned, "bg-earned"], ["Gastos", point.spent, "bg-spent"], [balance < 0 ? "Faltam" : "Sobram", Math.abs(balance), ""]] as const).map(([label, value, color]) => (
              <div key={label}>
                <dt className="flex items-center gap-1.5 text-sm text-soft">{color && <span className={`size-2.5 rounded-sm ${color}`} />}{label}</dt>
                <dd className={`font-display font-semibold ${!color && balance < 0 ? "text-danger" : ""}`}><Secret>{formatMoney(value)}</Secret></dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <svg width={width} height={HEIGHT} role="img" aria-label={title} tabIndex={empty ? undefined : 0} className="block touch-pan-y"
        onPointerDown={empty ? undefined : pick} onPointerMove={empty ? undefined : pick} onKeyDown={empty ? undefined : keys}
        onPointerLeave={(event) => event.pointerType === "mouse" && setActive(null)} onBlur={() => setActive(null)}>
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} className="stroke-line" />
            {!empty && !covered && <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" className="fill-soft text-xs tabular-nums">{compact(v)}</text>}
          </g>
        ))}
        {children({ x, y, band, active, base })}
      </svg>
      {empty ? <div className="absolute inset-x-0 top-0 grid h-64 place-content-center px-6 text-center"><div className="bg-surface p-2">{empty}</div></div> : !covered && <details className="mt-1 text-sm">
        <summary className="inline-flex min-h-10 items-center text-soft hover:text-ink">Ver os números</summary>
        <table className="w-full tabular-nums">
          <thead><tr className="text-left text-soft"><th className="py-1 font-normal">Período</th><th className="py-1 text-right font-normal">Ganhos</th><th className="py-1 text-right font-normal">Gastos</th></tr></thead>
          <tbody>
            {points.map((p) => <tr key={p.label} className="border-t border-line"><td className="py-1.5 first-letter:uppercase">{p.label}</td><td className="text-right">{formatMoney(p.earned)}</td><td className="text-right">{formatMoney(p.spent)}</td></tr>)}
          </tbody>
        </table>
      </details>}
    </div>
  );
}

/**
 * Curva suave que passa por todos os pontos sem inventar subida nem descida entre eles
 * (interpolação cúbica monótona, com pontos igualmente espaçados).
 */
function curve(xs: number[], ys: number[]): string {
  const n = xs.length;
  if (n < 2) return `M${xs[0]} ${ys[0]}`;
  const h = xs[1] - xs[0];
  const s = ys.slice(1).map((y, i) => (y - ys[i]) / h);
  const m = ys.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const [a, b] = [s[i - 1], s[i]];
    return (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), Math.abs(a + b) / 4);
  });
  m[0] = n > 2 ? (3 * s[0] - m[1]) / 2 : s[0];
  m[n - 1] = n > 2 ? (3 * s[n - 2] - m[n - 2]) / 2 : s[0];
  return ys.slice(1).reduce((path, y, i) =>
    `${path}C${xs[i] + h / 3} ${ys[i] + (m[i] * h) / 3} ${xs[i + 1] - h / 3} ${y - (m[i + 1] * h) / 3} ${xs[i + 1]} ${y}`, `M${xs[0]} ${ys[0]}`);
}

/** Ganhos e gastos somados dia a dia. O espaço entre as linhas é o que sobra (verde) ou falta (laranja). */
export function CrossChart({ points, days, empty }: { points: Point[]; days: number; empty?: ReactNode }) {
  const id = useId();
  return (
    <Plot points={points} total={points.at(-1) ?? { label: "", earned: 0, spent: 0 }} slots={days} title="Ganhos e gastos acumulados no mês" empty={empty}>
      {({ x, y, active, base }) => {
        const ticks = [1, 7, 14, 21, days].map((d) => <text key={d} x={x(d - 1)} y={HEIGHT - 6} textAnchor="middle" className="fill-soft text-xs tabular-nums">{d}</text>);
        if (empty) return ticks;
        const xs = points.map((_, i) => x(i));
        const last = xs[xs.length - 1];
        const lines = { earned: curve(xs, points.map((p) => y(p.earned))), spent: curve(xs, points.map((p) => y(p.spent))) };
        const shown = active ?? points.length - 1;
        return (
          <>
            {ticks}
            {([["earned", "spent"], ["spent", "earned"]] as const).map(([key, other]) => (
              <g key={key}>
                {/* Abaixo de uma linha e acima da outra: só a diferença fica pintada. */}
                <clipPath id={id + key}><path d={`${lines[other]}V0H${xs[0]}Z`} /></clipPath>
                <path d={`${lines[key]}V${base}H${xs[0]}Z`} clipPath={`url(#${id}${key})`} className={`wash ${key === "earned" ? "fill-earned" : "fill-spent"}`} />
              </g>
            ))}
            <line x1={x(shown)} x2={x(shown)} y1={PAD.top} y2={base} strokeDasharray={active === null ? "2 4" : undefined} className="stroke-soft" />
            {last < x(days - 1) - 60 && active === null && <text x={last + 8} y={PAD.top + 10} className="fill-soft text-xs">Hoje</text>}
            {(["earned", "spent"] as const).map((key) => (
              <path key={key} d={lines[key]} pathLength={1} fill="none" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" className={`draw ${key === "earned" ? "stroke-earned" : "stroke-spent"}`} />
            ))}
            {(["earned", "spent"] as const).map((key) => (
              <circle key={key} cx={x(shown)} cy={y(points[shown][key])} r="6" strokeWidth="2" className={`stroke-surface ${key === "earned" ? "fill-earned" : "fill-spent"}`} />
            ))}
          </>
        );
      }}
    </Plot>
  );
}

/** Um par de colunas por dia ou por mês. */
export function ColumnsChart({ points, title, empty }: { points: Point[]; title: string; empty?: ReactNode }) {
  const sum = (key: "earned" | "spent") => points.reduce((n, p) => n + p[key], 0);
  return (
    <Plot points={points} total={{ label: "Total do período", earned: sum("earned"), spent: sum("spent") }} slots={points.length} title={title} empty={empty}>
      {({ x, y, band, active, base }) => {
        const w = Math.min(24, band * 0.36);
        const bar = (left: number, value: number) => {
          const top = y(value);
          const r = Math.min(4, base - top);
          return `M${left} ${base}V${top + r}q0 ${-r} ${r} ${-r}H${left + w - r}q${r} 0 ${r} ${r}V${base}z`;
        };
        return points.map((p, i) => (
          <g key={p.label}>
            {active === i && <rect x={x(i) - band / 2} y={PAD.top} width={band} height={base - PAD.top} rx="6" className="fill-raised" />}
            <text x={x(i)} y={HEIGHT - 6} textAnchor="middle" className={`text-xs ${active === i ? "fill-ink" : "fill-soft"}`}>{p.tick}</text>
            {p.earned > 0 && <path d={bar(x(i) - w - 1, p.earned)} className="grow-up fill-earned" />}
            {p.spent > 0 && <path d={bar(x(i) + 1, p.spent)} className="grow-up fill-spent" />}
          </g>
        ));
      }}
    </Plot>
  );
}
