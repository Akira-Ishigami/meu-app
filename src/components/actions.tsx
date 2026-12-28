"use client";

import { useOptimistic, useState, useTransition } from "react";
import type { Act } from "@/lib/offline/act";
import { isQueued, queuedValue, run, useOutbox } from "@/lib/offline/outbox";
import type { ActionResult } from "@/lib/types";

const FAILED: ActionResult = { error: "Não foi possível salvar. Tente de novo." };

/** Marca e desmarca com resposta imediata; volta atrás se o servidor falhar. */
export function CheckToggle({ checked, label, action }: {
  checked: boolean;
  label: string;
  action: Act;
}) {
  const [value, setValue] = useOptimistic(queuedValue(useOutbox().items, action) ?? checked);
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();

  return (
    <span className="flex flex-col items-center">
      <button
        type="button"
        role="checkbox"
        aria-checked={value}
        aria-label={label}
        className="group -m-2.5 grid size-11 place-items-center"
        onClick={() =>
          startTransition(async () => {
            navigator.vibrate?.(12);
            setValue(!value);
            const result = await run(action, !value).catch(() => FAILED);
            setError(result.error);
          })
        }
      >
        <span className={`grid size-5.5 place-items-center rounded-full border-[1.5px] ${value ? "check-pop border-accent bg-accent text-ground" : "border-soft group-hover:border-ink"}`}>
          {value && (
            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3.5 8.5l3 3 6-7" />
            </svg>
          )}
        </span>
      </button>
      {error && <span role="alert" className="mt-2 max-w-20 text-center text-xs text-danger">Não salvou</span>}
    </span>
  );
}

/** Liga e desliga, com resposta imediata. */
export function Switch({ checked, label, action }: { checked: boolean; label: string; action: Act }) {
  const [value, setValue] = useOptimistic(queuedValue(useOutbox().items, action) ?? checked);
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();
  return (
    <span className="flex shrink-0 flex-col items-end">
      <button type="button" role="switch" aria-checked={value} aria-label={label} className="-my-1.5 grid h-11 w-13 place-items-center"
        onClick={() => startTransition(async () => {
          navigator.vibrate?.(12);
          setValue(!value);
          setError((await run(action, !value).catch(() => FAILED)).error);
        })}>
        <span className={`flex h-7 w-12 items-center rounded-full p-0.5 transition-colors ${value ? "bg-accent" : "border border-soft"}`}>
          <span className={`size-6 rounded-full transition-transform ${value ? "translate-x-5 bg-ground" : "scale-75 bg-soft"}`} />
        </span>
      </button>
      {error && <span role="alert" className="mt-2 max-w-24 text-right text-xs text-danger">Não salvou</span>}
    </span>
  );
}

export function ActionButton({ children, action, confirm: question, className = "btn btn-quiet px-3 text-sm" }: {
  className?: string;
  children: string;
  action: Act | (() => Promise<ActionResult>);
  confirm?: string;
}) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const queued = isQueued(useOutbox().items, action);
  return (
    <>
      <button
        type="button"
        disabled={pending || queued}
        className={className}
        onClick={() => {
          if (question && !window.confirm(question)) return;
          startTransition(async () => setError((await run(action).catch(() => FAILED)).error));
        }}
      >
        {queued ? "Na fila" : children}
      </button>
      {error && <span role="alert" className="self-center text-sm text-danger">{error}</span>}
    </>
  );
}
