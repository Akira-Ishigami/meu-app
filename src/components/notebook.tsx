"use client";

import Link from "next/link";
import { chapterHref, pageOfNote } from "@/lib/bible";
import { compressPhoto, PHOTO_ERROR } from "@/lib/compress";
import type { Note } from "@/lib/types";
import { useNote, type Draft } from "@/lib/use-note";
import { ActionButton } from "./actions";
import { Dictate } from "./dictate";
import { SwipeNav } from "./swipe";
import { act } from "@/lib/offline/act";

/** Folha do caderno. Salva sozinha enquanto a pessoa escreve. */
export function NotebookPage({ note, page, total, previous, next }: {
  note?: Note; page: number; total: number; previous?: string; next?: string;
}) {
  const { draft, change, photo, status, setStatus, save, area, heading } = useNote(note);
  const chapter = note && pageOfNote(note.id);

  const set = (key: keyof Draft) => (event: { target: { value: string } }) => change({ [key]: event.target.value });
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
            <div className="flex min-h-16 shrink-0 items-end gap-3">
              {/* Quebra a linha quando o título é comprido; Enter passa para o texto. */}
              <textarea ref={heading} rows={1} value={draft.title} onChange={(event) => change({ title: event.target.value.replace(/[\r\n]+/g, " ") })}
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); area.current?.focus(); } }}
                maxLength={200} placeholder="Título" aria-label="Título" className="on-rule block min-w-0 flex-1 resize-none overflow-hidden !text-[1.75rem]" />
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
      <div className="mt-3 flex flex-wrap items-start gap-2">
        <Dictate area={area} write={(content) => change({ content })} />
        {chapter && <Link href={chapterHref(chapter.book, chapter.chapter)} className="btn border border-line">Abrir na Bíblia</Link>}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center">
          {previous ? <Link href={`/anotacoes/${previous}`} className={turn} aria-label="Folha anterior">‹</Link> : <span className={`${turn} opacity-30`} aria-hidden>‹</span>}
          <span className="text-sm text-soft">{!note ? "Folha nova" : page ? `Folha ${page} de ${total}` : "Folha apagada"}</span>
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
          {note && <ActionButton confirm={note.archived_at ? undefined : "Apagar esta anotação? Dá para recuperar em Ver apagadas, no índice."} action={act("archiveNote", note.id, !note.archived_at)}>{note.archived_at ? "Restaurar" : "Apagar"}</ActionButton>}
        </div>
      </div>
    </>
  );
}
