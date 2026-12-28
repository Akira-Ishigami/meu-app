"use client";

import { useOptimistic, useState, useTransition } from "react";
import type { Act } from "@/lib/offline/act";
import { queuedValue, run, useOutbox } from "@/lib/offline/outbox";
import { vibrate } from "./swipe";

/** Marca a leitura do dia como feita, com resposta imediata. */
export function ReadButton({ done, action }: { done: boolean; action: Act }) {
  const [value, setValue] = useOptimistic(queuedValue(useOutbox().items, action) ?? done);
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();
  return (
    <div>
      <button type="button" aria-pressed={value} className={`btn ${value ? "border border-ground/40" : "bg-ground text-ink"}`}
        onClick={() => startTransition(async () => {
          vibrate(12);
          setValue(!value);
          setError((await run(action, !value).catch(() => ({ error: "Não salvou. Tente de novo." }))).error);
        })}>
        {value ? "Lido" : "Marcar como lido"}
      </button>
      {error && <p role="alert" className="mt-1 text-sm font-medium">{error}</p>}
    </div>
  );
}
