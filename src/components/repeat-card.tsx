"use client";

import { useOptimistic, useState, useTransition } from "react";
import type { Act } from "@/lib/offline/act";
import { queuedValue, run, useOutbox } from "@/lib/offline/outbox";
import { vibrate } from "./swipe";

type Item = { id: string; time: string; done: boolean; action: Act };

/** Lembrete que se repete no dia (beber água) em um cartão só, com um botão por horário. */
export function RepeatCard({ title, items, next }: { title: string; items: Item[]; next?: string }) {
  const waiting = useOutbox().items;
  const current = items.map((i) => ({ ...i, done: queuedValue(waiting, i.action) ?? i.done }));
  const [state, setDone] = useOptimistic(current, (list, change: { id: string; done: boolean }) =>
    list.map((i) => (i.id === change.id ? { ...i, done: change.done } : i)));
  const [error, setError] = useState(false);
  const [, startTransition] = useTransition();
  const done = state.filter((i) => i.done).length;

  return (
    <li className="py-4">
      <p className="flex items-baseline justify-between gap-3">
        <span>{title}</span>
        <span className="text-sm text-soft tabular-nums">{done} de {state.length}</span>
      </p>
      <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-2">
        {state.map((i) => (
          <button key={i.id} type="button" role="checkbox" aria-checked={i.done} aria-label={`${title}, ${i.time}`}
            onClick={() => {
              vibrate(12);
              startTransition(async () => {
                setDone({ id: i.id, done: !i.done });
                const result = await run(i.action, !i.done).catch(() => ({ error: "falhou" }));
                setError(Boolean(result.error));
              });
            }}
            className={`press min-h-11 rounded-xl border font-display tabular-nums ${i.done ? "check-pop border-accent bg-accent text-ground" : i.id === next ? "border-accent text-accent" : "border-line"}`}>
            {i.time}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">Não foi possível salvar. Tente de novo.</p>}
    </li>
  );
}
