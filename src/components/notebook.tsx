"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { compressPhoto, PHOTO_ERROR } from "@/lib/compress";
import { noteArgs, queuedItems, ready, run } from "@/lib/offline/outbox";
import type { Note } from "@/lib/types";
import { ActionButton } from "./actions";
import { SwipeNav } from "./swipe";
import { act } from "@/lib/offline/act";

type Draft = { title: string; content: string; tags: string };
type Status = "" | "Salvando..." | "Salvo" | "Salvo no aparelho" | { error: string };

/** Folha do caderno. Salva sozinha enquanto a pessoa escreve. */
export function NotebookPage({ note, page, total, previous, next }: {
  note?: Note; page: number; total: number; previous?: string; next?: string;
}) {
  const [draft, setDraft] = useState<Draft>({ title: note?.title ?? "", content: note?.content ?? "", tags: note?.tags.join(", ") ?? "" });
  const router = useRouter();
  const [photo, setPhoto] = useState(note?.photo_id ? `/api/fotos/${note.photo_id}` : undefined);
  const [status, setStatus] = useState<Status>("");
  const id = useRef(note?.id ?? null);
  const noteId = note?.id;
  const latest = useRef(draft);
  const saved = useRef(JSON.stringify(draft));
  const queue = useRef<Promise<void>>(Promise.resolve());
  const area = useRef<HTMLTextAreaElement>(null);

  // Texto escrito sem internet e ainda não enviado vale mais do que a cópia guardada da tela.
  useEffect(() => {
    const waiting = noteId ?? new URLSearchParams(location.search).get("folha");
    if (!waiting) return;
    let left = false;
    void ready().then(() => {
      if (left) return;
      const queued = queuedItems().find((q) => q.name === "saveNote" && noteArgs(q)[0] === waiting);
      // Já foi enviada: abre a folha de verdade.
      if (!queued) return noteId ? undefined : router.replace(`/anotacoes/${waiting}`);
      const { title, content, tags, photo } = noteArgs(queued)[1];
      id.current = waiting;
      saved.current = JSON.stringify({ title, content, tags });
      setDraft({ title, content, tags });
      if (photo) setPhoto(photo);
      setStatus("Salvo no aparelho");
    });
    return () => { left = true; };
  }, [noteId, router]);

  // Uma gravação por vez, na ordem em que foram feitas.
  const save = useCallback((newPhoto?: string) => {
    queue.current = queue.current.then(async () => {
      const value = latest.current;
      const snapshot = JSON.stringify(value);
      if (!newPhoto && snapshot === saved.current) return;
      if (!value.title.trim() && !value.content.trim()) {
        if (newPhoto) setStatus({ error: "Escreva um título antes de colar a foto." });
        return;
      }
      setStatus("Salvando...");
      const result = await run(act("saveNote", (id.current ??= crypto.randomUUID()), { ...value, photo: newPhoto, create: !noteId }))
        .catch(() => ({ error: "O texto ainda não foi salvo. Tente de novo.", queued: false }));
      if (result.error) return setStatus({ error: result.error });
      saved.current = snapshot;
      if (newPhoto) setPhoto(newPhoto);
      setStatus(result.queued ? "Salvo no aparelho" : "Salvo");
    });
    return queue.current;
  }, [noteId]);

  useEffect(() => {
    latest.current = draft;
    const element = area.current;
    if (element) {
      // A folha cresce com o texto.
      element.style.height = "0";
      element.style.height = `${element.scrollHeight}px`;
    }
    const timer = setTimeout(save, 1000);
    return () => clearTimeout(timer);
  }, [draft, save]);

  useEffect(() => {
    const flush = () => { if (document.visibilityState === "hidden") save(); };
    const warn = (event: BeforeUnloadEvent) => { if (JSON.stringify(latest.current) !== saved.current) event.preventDefault(); };
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("beforeunload", warn);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("beforeunload", warn);
      save();
    };
  }, [save]);

  const set = (key: keyof Draft) => (event: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: event.target.value }));
  const turn = "btn btn-quiet px-3";

  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-2">
        <Link href="/anotacoes" className="btn btn-quiet -ml-3 px-3">Índice</Link>
        <p role="status" className={`text-sm ${typeof status === "object" ? "text-danger" : "text-soft"}`}>{typeof status === "object" ? status.error : status}</p>
      </div>
      <SwipeNav top previous={previous ? `/anotacoes/${previous}` : "/anotacoes"} next={next ? `/anotacoes/${next}` : note ? "/anotacoes/nova" : null}>
        <div className="book">
          <article className="paper">
            <div className="flex h-16 shrink-0 items-end gap-3">
              <input value={draft.title} onChange={set("title")} maxLength={200} placeholder="Título" aria-label="Título" className="on-rule !text-[1.75rem]" />
              {page > 0 && <span className="on-rule shrink-0 text-lg text-[var(--paper-soft)]">{page}</span>}
            </div>
            <textarea ref={area} value={draft.content} onChange={set("content")} placeholder="Escreva aqui" aria-label="Texto da anotação"
              className="on-rule block shrink-0 grow resize-none overflow-hidden" autoFocus={!note} />
            {photo && (
              <div className="grid h-72 shrink-0 place-items-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- foto privada, sem otimização no servidor */}
                <img src={photo} alt="Foto colada na folha" className="max-h-64 -rotate-1 border-4 border-white object-contain shadow-md" />
              </div>
            )}
            <input value={draft.tags} onChange={set("tags")} placeholder="Etiquetas, separadas por vírgula" aria-label="Etiquetas" className="on-rule shrink-0 !text-lg !text-[var(--paper-soft)]" />
          </article>
        </div>
      </SwipeNav>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center">
          {previous ? <Link href={`/anotacoes/${previous}`} className={turn} aria-label="Folha anterior">‹</Link> : <span className={`${turn} opacity-30`} aria-hidden>‹</span>}
          <span className="text-sm text-soft">{!note ? "Folha nova" : page ? `Folha ${page} de ${total}` : "Folha arquivada"}</span>
          {next ? <Link href={`/anotacoes/${next}`} className={turn} aria-label="Próxima folha">›</Link> : <span className={`${turn} opacity-30`} aria-hidden>›</span>}
        </div>
        <div className="flex">
          <label className="btn btn-quiet cursor-pointer px-3 text-sm has-focus-visible:outline-2 has-focus-visible:outline-accent">
            {photo ? "Trocar foto" : "Colar foto"}
            <input type="file" accept="image/*" className="sr-only" onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              try { await save(await compressPhoto(file)); } catch { setStatus({ error: PHOTO_ERROR }); }
            }} />
          </label>
          {note && <ActionButton action={act("archiveNote", note.id, !note.archived_at)}>{note.archived_at ? "Restaurar" : "Arquivar"}</ActionButton>}
        </div>
      </div>
    </>
  );
}
