"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatTimestamp, nowLocal } from "@/lib/dates";
import { describe } from "@/lib/offline/describe";
import { discard, flush, isOffline, onChange, ready, retry, setOffline, useOutbox, whenLocked } from "@/lib/offline/outbox";
import { saveCurrent, savePages } from "@/lib/offline/pages";

/** Aviso de conexão e fila de envio. Também cuida de enviar e de guardar as telas. */
export function OfflineStatus({ onLocked }: { onLocked: () => void }) {
  const { items, offline, sending } = useOutbox();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [saved, setSaved] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const hadItems = useRef(false);
  const router = useRouter();
  const wasOffline = useRef(false);

  useEffect(() => {
    let later: ReturnType<typeof setTimeout>;
    // Espera a pessoa terminar de mexer antes de atualizar as cópias.
    const refreshCopies = (save: () => Promise<void>, wait: number) => {
      clearTimeout(later);
      later = setTimeout(() => void save(), wait);
    };
    whenLocked(onLocked);
    onChange(() => refreshCopies(saveCurrent, 6000));
    const sync = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) void flush();
    };
    const wake = () => { if (document.visibilityState === "visible") sync(); };
    void ready().then(() => {
      const at = Number(document.documentElement.dataset.offline);
      if (at) {
        setSaved(formatTimestamp(new Date(at).toISOString()) + (nowLocal(new Date(at)).date === nowLocal().date ? "" : " (outro dia)"));
        setOffline(true);
      }
      sync();
      refreshCopies(savePages, 15_000);
    });
    addEventListener("online", sync);
    addEventListener("offline", sync);
    document.addEventListener("visibilitychange", wake);
    // O aparelho nem sempre avisa que a internet voltou.
    const timer = setInterval(() => { if (isOffline()) void flush(); }, 15_000);
    return () => {
      clearTimeout(later);
      clearInterval(timer);
      removeEventListener("online", sync);
      removeEventListener("offline", sync);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [onLocked]);

  const waiting = items.filter((i) => !i.error).length;
  const failed = items.length - waiting;
  // Voltou e já enviou tudo: troca a cópia guardada pelo que está no servidor.
  useEffect(() => {
    if (offline) wasOffline.current = true;
    else if (wasOffline.current && !waiting) {
      wasOffline.current = false;
      router.refresh();
    }
  }, [offline, waiting, router]);
  useEffect(() => {
    if (items.length) hadItems.current = true;
    else if (hadItems.current && !offline) {
      hadItems.current = false;
      const show = setTimeout(() => setSent(true), 0);
      const hide = setTimeout(() => setSent(false), 4000);
      return () => { clearTimeout(show); clearTimeout(hide); };
    }
  }, [items.length, offline]);

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  const text = offline ? `Sem internet${waiting ? ` (${waiting})` : ""}`
    : failed ? `${failed} não enviado${failed > 1 ? "s" : ""}`
    : waiting ? (sending ? `Enviando ${waiting}` : `${waiting} para enviar`)
    : sent ? "Tudo enviado" : "";
  return (
    <>
      <div role="status">
        {text && (
          <button type="button" onClick={() => setOpen(true)}
            className={`press fixed left-4 bottom-[calc(4.75rem+var(--dock)+var(--alert)+env(safe-area-inset-bottom))] z-10 inline-flex min-h-12 items-center gap-2 rounded-full border bg-raised px-4 text-sm font-medium shadow-lg shadow-black/40 md:bottom-[calc(1.5rem+var(--dock)+var(--alert))] md:left-60 ${failed && !offline ? "border-danger text-danger" : "border-line text-ink"}`}>
            <span aria-hidden className={`size-2 rounded-full ${offline ? "bg-soft" : failed ? "bg-danger" : "bg-earned"}`} />{text}
          </button>
        )}
      </div>
      {open && (
        <dialog ref={dialog} className="sheet" aria-label="Conexão" onClose={() => setOpen(false)}>
          <h2 className="font-display text-xl font-semibold">{offline ? "Você está sem internet" : failed ? "Nem tudo foi enviado" : waiting ? "Enviando" : "Tudo enviado"}</h2>
          {offline && (
            <p className="mt-2 text-soft">
              Pode continuar marcando, anotando e lançando. Tudo fica guardado neste aparelho e é enviado quando a internet voltar. A conversa com o Claude e a troca de plano de leitura precisam de internet.
              {saved && ` Esta tela foi guardada em ${saved}.`}
            </p>
          )}
          {items.length > 0 && (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {items.map((q) => (
                <li key={q.seq} className="py-3">
                  <p className="break-words">{describe(q)}</p>
                  <p className={`text-sm ${q.error ? "text-danger" : "text-soft"}`}>{q.error ?? `Guardado em ${formatTimestamp(new Date(q.at).toISOString())}`}</p>
                  {q.error && (
                    <p className="mt-1 -ml-3 flex">
                      <button type="button" className="btn btn-quiet px-3 text-sm" onClick={() => void retry(q)}>Tentar de novo</button>
                      <button type="button" className="btn btn-quiet px-3 text-sm" onClick={() => { if (confirm("Descartar esta alteração? Ela não será enviada.")) void discard(q.seq); }}>Descartar</button>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex justify-end gap-2">
            {offline && <button type="button" className="btn btn-quiet" onClick={() => void flush()}>Tentar agora</button>}
            <button type="button" className="btn btn-primary" onClick={() => dialog.current?.close()}>Fechar</button>
          </div>
        </dialog>
      )}
    </>
  );
}
