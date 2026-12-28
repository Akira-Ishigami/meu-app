"use client";

import { useState } from "react";
import { liters } from "@/lib/water";
import { useRepeat, type RepeatItem } from "./repeat-card";
import { useNow } from "./rest-screen";

type Cup = RepeatItem & { ml: number };

/** Copo que enche conforme a pessoa bebe. */
export function WaterDay({ cups }: { cups: Cup[] }) {
  const { state, toggle, error, done } = useRepeat(cups);
  const [last, setLast] = useState<string>();
  const time = useNow()?.time;
  const size = new Map(cups.map((c) => [c.id, c.ml]));
  const sum = (list: { id: string }[]) => list.reduce((n, i) => n + size.get(i.id)!, 0);
  const [total, drunk] = [sum(state), sum(state.filter((i) => i.done))];
  // O copo do horário que já chegou; adiantado, conta o próximo.
  const next = state.find((i) => !i.done);
  const late = time ? state.filter((i) => !i.done && i.time < time).length : 0;
  const undo = state.find((i) => i.id === last && i.done);
  const level = 100 - (drunk / total) * 100;

  return (
    <>
      <section className="flex items-center gap-6 rounded-2xl bg-surface p-5">
        <svg viewBox="0 0 100 130" className="h-48 shrink-0" role="img" aria-label={`${done} de ${state.length} copos`}>
          <defs><clipPath id="copo"><path d="M10 6h80l-9 112a8 8 0 0 1-8 7H27a8 8 0 0 1-8-7z" /></clipPath></defs>
          <g clipPath="url(#copo)">
            <rect width="100" height="130" className="fill-ground" />
            <g className="water-level" style={{ transform: `translateY(${10 + level * 1.15}px)` }}>
              <path d="M-100 4q12.500-8 25 0t25 0 25 0 25 0 25 0 25 0 25 0 25 0V140H-100z" className="fill-water" />
            </g>
          </g>
          <path d="M10 6h80l-9 112a8 8 0 0 1-8 7H27a8 8 0 0 1-8-7z" className="fill-none stroke-soft" strokeWidth="2.500" strokeLinejoin="round" />
        </svg>
        <div className="min-w-0">
          <p className="font-display text-4xl font-semibold tracking-tight tabular-nums">{liters(drunk)}</p>
          <p className="text-soft">de {liters(total)} hoje</p>
          <p className="mt-3">{done} de {state.length} {state.length === 1 ? "copo" : "copos"}</p>
          <p className={late > 1 ? "text-accent" : "text-soft"}>{!next ? "Meta do dia batida" : late > 1 ? `${late} copos atrasados` : `Próximo às ${next.time}`}</p>
        </div>
      </section>

      <div className="mt-4 flex gap-2">
        <button type="button" disabled={!next} className="btn btn-primary min-h-14 flex-1 text-lg" onClick={() => { if (next) { setLast(next.id); toggle(next); } }}>
          {next ? `Bebi um copo de ${size.get(next.id)} ml` : "Tudo bebido por hoje"}
        </button>
        {undo && <button type="button" className="btn btn-quiet min-h-14" onClick={() => { setLast(undefined); toggle(undo); }}>Desfazer</button>}
      </div>
      {late > 1 && <p className="mt-2 text-sm text-soft">Não precisa beber tudo de uma vez. Siga um copo por horário.</p>}
      {error && <p role="alert" className="mt-2 text-danger">Não foi possível salvar. Tente de novo.</p>}

      <h2 className="mt-9 mb-3 font-medium text-soft">Horários de hoje</h2>
      <div className="grid grid-cols-4 gap-2">
        {state.map((i) => (
          <button key={i.id} type="button" role="checkbox" aria-checked={i.done} aria-label={`Copo das ${i.time}`} onClick={() => toggle(i)}
            className={`press min-h-12 rounded-xl border font-display tabular-nums ${i.done ? "border-water bg-water text-ground" : i.id === next?.id ? "border-water text-water" : "border-line"}`}>{i.time}</button>
        ))}
      </div>
    </>
  );
}
