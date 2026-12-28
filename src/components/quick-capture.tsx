"use client";

import { useRef, useState, useTransition } from "react";
import { act } from "@/lib/offline/act";
import { run } from "@/lib/offline/outbox";

export function QuickCapture() {
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      className="mt-6"
      onSubmit={(event) => {
        event.preventDefault();
        const text = input.current?.value.trim();
        if (!text) return;
        startTransition(async () => {
          const result = await run(act("quickCapture", text)).catch(() => ({ error: "Não foi possível guardar. Tente de novo.", queued: false }));
          if (result.error) return setMessage({ text: result.error, error: true });
          if (input.current) input.current.value = "";
          setMessage({ text: result.queued ? "Guardado no aparelho. Vai para Tarefas quando a internet voltar." : "Guardado em Tarefas, sem prazo." });
        });
      }}
    >
      <div className="flex gap-2">
        <input ref={input} maxLength={200} placeholder="Anote antes que esqueça" aria-label="Captura rápida" onChange={() => setMessage(undefined)} />
        <button className="btn btn-primary" disabled={pending}>Guardar</button>
      </div>
      {message && <p role={message.error ? "alert" : "status"} className={`mt-2 text-sm ${message.error ? "text-danger" : "text-soft"}`}>{message.text}</p>}
    </form>
  );
}
