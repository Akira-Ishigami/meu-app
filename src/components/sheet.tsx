"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Painel de detalhes. Pode ter formulários (FormSheet) dentro. */
export function Sheet({ title, trigger, triggerClassName, children }: { title: string; trigger: ReactNode; triggerClassName: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  return (
    <>
      <button type="button" className={triggerClassName} onClick={() => setOpen(true)}>{trigger}</button>
      {open && (
        // O fechar de um formulário aberto por cima não pode fechar este painel junto.
        <dialog ref={dialog} className="sheet text-left" aria-label={title} onClose={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          {children}
          <div className="mt-6 flex justify-end">
            <button type="button" className="btn btn-quiet" onClick={() => dialog.current?.close()}>Fechar</button>
          </div>
        </dialog>
      )}
    </>
  );
}
