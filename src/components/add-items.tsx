"use client";

import { useRef, useState, useTransition } from "react";
import { act } from "@/lib/offline/act";
import { run, useOutbox } from "@/lib/offline/outbox";

export function AddItems({ listId, listName }: { listId: string; listName: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const waiting = useOutbox().items.filter((q) => q.name === "addListItems" && q.args[0] === listId);
  return (
    <form className="mt-3" onSubmit={(event) => {
      event.preventDefault();
      const text = input.current?.value ?? "";
      if (!text.trim()) return;
      startTransition(async () => {
        const result = await run(act("addListItems", listId, text)).catch(() => ({ error: "Não foi possível salvar. Tente de novo." }));
        setError(result.error);
        if (!result.error && input.current) input.current.value = "";
      });
    }}>
      {waiting.map((q) => <p key={q.seq} className="mb-2 text-soft">{String(q.args[1])} (esperando internet)</p>)}
      <div className="flex gap-2">
        <input ref={input} placeholder="Arroz, feijão, café" aria-label={`Adicionar itens em ${listName}`} />
        <button className="btn btn-quiet border border-line" disabled={pending}>Adicionar</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </form>
  );
}
