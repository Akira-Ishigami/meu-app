"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import type { Act } from "@/lib/offline/act";
import { run } from "@/lib/offline/outbox";

type Props = {
  title: string;
  trigger: ReactNode;
  triggerClassName?: string;
  action: Act;
  /** Já abre ao aparecer. */
  startOpen?: boolean;
  children: ReactNode;
};

const CONNECTION_ERROR = "Sem resposta do servidor. Verifique a conexão e tente de novo.";

/** Botão que abre um formulário em painel. Em caso de erro, mantém o que foi digitado. */
export function FormSheet({ title, trigger, triggerClassName, action, startOpen = false, children }: Props) {
  const [open, setOpen] = useState(startOpen);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  function show() {
    setError(undefined);
    setOpen(true);
  }

  return (
    <>
      <button type="button" onClick={show} className={triggerClassName ?? "btn btn-primary"}>
        {trigger}
      </button>
      {open && (
        <dialog ref={dialog} className="sheet text-left" aria-label={title} onClose={() => setOpen(false)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              setError(undefined);
              startTransition(async () => {
                const result = await run(action, form).catch(() => ({ error: CONNECTION_ERROR }));
                if (result?.error) setError(result.error);
                else dialog.current?.close();
              });
            }}
          >
            <h2 className="mb-5 font-display text-xl font-semibold">{title}</h2>
            <div className="grid gap-4">{children}</div>
            {error && <p role="alert" className="mt-4 text-danger">{error}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" className="btn btn-quiet" onClick={() => dialog.current?.close()}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={pending}>
                {pending ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
