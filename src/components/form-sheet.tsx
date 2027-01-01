"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import type { Act } from "@/lib/offline/act";
import { run } from "@/lib/offline/outbox";
import { ActionButton } from "./actions";
import { Icon } from "./icon";

type Props = {
  title: string;
  trigger: ReactNode;
  triggerClassName?: string;
  action: Act;
  /** Já abre ao aparecer. */
  startOpen?: boolean;
  /** Tira o item de dentro do próprio formulário de edição. */
  remove?: { action: Act; confirm?: string };
  /** Outra ação sobre o item, acima dos botões. */
  extra?: ReactNode;
  children: ReactNode;
};

const CONNECTION_ERROR = "Sem resposta do servidor. Verifique a conexão e tente de novo.";

/** Lápis ao lado do nome: mostra que tocar ali abre a edição. */
export const EditMark = () => (
  <span className="ml-1 inline-block align-[-0.1em] text-soft">
    <Icon path="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3" className="size-4" /><span className="sr-only">, editar</span>
  </span>
);

/** Botão que abre um formulário em painel. Em caso de erro, mantém o que foi digitado. */
export function FormSheet({ title, trigger, triggerClassName, action, startOpen = false, remove, extra, children }: Props) {
  const [open, setOpen] = useState(startOpen);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!open || !dialog.current) return;
    dialog.current.showModal();
    // Ao editar, o foco não fica no primeiro campo: no iPhone o teclado subiria por cima do formulário.
    if (dialog.current.querySelector<HTMLInputElement>("input:not([type=hidden]), textarea")?.value) dialog.current.focus();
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
        <dialog ref={dialog} tabIndex={-1} className="sheet text-left" aria-label={title} onClose={() => setOpen(false)}>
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
            {extra && <div className="mt-4 flex flex-wrap gap-2">{extra}</div>}
            <div className="mt-6 flex justify-end gap-2">
              {remove && <span className="mr-auto -ml-3 flex flex-wrap"><ActionButton action={remove.action} confirm={remove.confirm ?? "Apagar?"}>Apagar</ActionButton></span>}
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
