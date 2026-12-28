"use client";

import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import { formatMoney } from "@/lib/money";
import type { Point } from "@/lib/period";

// Só na memória: ao reabrir ou bloquear o app, os valores voltam a ficar escondidos.
let shown = false;
const listeners = new Set<() => void>();
const setShown = (value: boolean) => {
  shown = value;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const hideMoney = () => setShown(false);
export const useMoneyShown = () => useSyncExternalStore(subscribe, () => shown, () => false);

/** Valor que só aparece com o olho aberto. */
export function Secret({ children }: { children: ReactNode }) {
  return useMoneyShown() ? <span className="peep">{children}</span>
    : <span className="whitespace-nowrap"><span aria-hidden>R$ ••••••</span><span className="sr-only">Valor escondido</span></span>;
}

/** Frase pronta com valores no meio: só os valores ficam atrás do olho. */
export function SecretText({ text }: { text: string }) {
  return text.split(/(-?R\$\s?[\d.]*\d(?:,\d{1,2})?)/).map((part, i) => (i % 2 ? <Secret key={i}>{part}</Secret> : part));
}

/** Abre e fecha todos os valores da tela Dinheiro de uma vez. */
export function EyeButton({ small = false }: { small?: boolean }) {
  const open = useMoneyShown();
  return (
    <button type="button" onClick={() => setShown(!open)} aria-pressed={open} aria-label={open ? "Esconder os valores" : "Mostrar os valores"}
      className={`press eye grid shrink-0 place-items-center rounded-full border ${small ? "size-11" : "size-14"} ${open ? "border-accent text-accent" : "border-line text-soft"}`} data-open={open}>
      <svg viewBox="0 0 24 24" className={small ? "size-6" : "size-7"} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <g className="eye-open"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z" /><circle cx="12" cy="12" r="3" /></g>
        <path className="eye-shut" d="M2.500 10.500S6 15.500 12 15.500s9.500-5 9.500-5M12 15.500v3M6.500 14l-1.700 2.500M17.500 14l1.700 2.500" />
      </svg>
    </button>
  );
}

/** Quanto entrou no ano, atrás do olho mágico. */
export function YearIncome({ year, points, href }: { year: string; points: Point[]; href?: string }) {
  const open = useMoneyShown();
  const earning = points.filter((p) => p.earned > 0);
  const total = earning.reduce((sum, p) => sum + p.earned, 0);
  const best = earning.reduce<Point | undefined>((a, b) => (a && a.earned >= b.earned ? a : b), undefined);
  return (
    <section className="mt-6 rounded-2xl bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-soft">Faturamento de {year}</h2>
          <p className="mt-1 font-display text-3xl font-semibold tracking-tight tabular-nums"><Secret>{formatMoney(total)}</Secret></p>
        </div>
        <EyeButton />
      </div>
      {open && best && (
        <dl className="peep mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3">
          <div><dt className="text-sm text-soft">{earning.length === 1 ? "1 mês com ganho" : `Média de ${earning.length} meses`}</dt><dd className="mt-0.5 font-medium tabular-nums">{formatMoney(Math.round(total / earning.length))}</dd></div>
          <div><dt className="text-sm text-soft">Melhor mês</dt><dd className="mt-0.5 font-medium first-letter:uppercase">{best.label}</dd></div>
        </dl>
      )}
      {open && href && <Link href={href} scroll={false} className="mt-1 inline-flex min-h-11 items-center text-soft hover:text-ink">Ver mês a mês</Link>}
    </section>
  );
}
