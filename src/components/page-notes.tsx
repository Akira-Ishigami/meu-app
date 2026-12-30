"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { PAGE_MARK, pageNoteId } from "@/lib/bible";
import { act } from "@/lib/offline/act";
import { run } from "@/lib/offline/outbox";
import type { Note } from "@/lib/types";
import { useNote } from "@/lib/use-note";
import { ActionButton } from "./actions";
import { Dictate } from "./dictate";
import { vibrate } from "./swipe";

type PageActions = { marked: boolean; toggle: () => void; /** Leva para a anotação; com versículo, já começa a linha dele. */ write: (verse?: number) => void };
const Context = createContext<PageActions>({ marked: false, toggle: () => {}, write: () => {} });
export const usePageNotes = () => useContext(Context);

const split = (tags: string) => tags.split(",").map((t) => t.trim()).filter(Boolean);

/** Marca e anotação de um capítulo. As duas ficam na folha dele no caderno. */
export function PageNotes({ title, book, chapter, note, children }: { title: string; book: number; chapter: number; note?: Note; children: ReactNode }) {
  const id = pageNoteId(book, chapter);
  const { draft, change, status, save, area } = useNote(note, { id, title, tags: "bíblia" });
  const marked = split(draft.tags).includes(PAGE_MARK) && !note?.archived_at;
  const archived = Boolean(note?.archived_at);

  const toggle = useCallback(() => {
    vibrate(12);
    const others = split(draft.tags).filter((t) => t !== PAGE_MARK);
    change({ tags: [...others, ...(marked ? [] : [PAGE_MARK])].join(", ") });
    void save();
    if (archived) void run(act("archiveNote", id, false)).catch(() => {});
  }, [draft.tags, marked, archived, change, save, id]);

  const write = useCallback((verse?: number) => {
    const field = area.current;
    if (!field) return document.getElementById("anotar")?.scrollIntoView({ block: "center" });
    if (verse) change({ content: `${field.value.trimEnd()}${field.value.trim() ? "\n\n" : ""}Versículo ${verse}: ` });
    // O foco precisa ser imediato para o teclado do iPhone abrir.
    field.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      field.setSelectionRange(field.value.length, field.value.length);
      field.scrollIntoView({ block: "center" });
    });
  }, [area, change]);

  const actions = useMemo(() => ({ marked, toggle, write }), [marked, toggle, write]);
  const failed = typeof status === "object";

  return (
    <Context value={actions}>
      {children}
      <section id="anotar" className="mx-2 mt-6 rounded-2xl bg-surface p-4 md:mx-0" aria-labelledby="anotar-titulo">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="anotar-titulo" className="font-medium">Sobre {title}</h2>
          <p role="status" className={`text-sm ${failed ? "text-danger" : "text-soft"}`}>{failed ? status.error : status}</p>
        </div>
        {archived ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-soft">A anotação desta página está arquivada.</p>
            <ActionButton action={act("archiveNote", id, false)}>Restaurar</ActionButton>
          </div>
        ) : (
          <>
            <textarea ref={area} value={draft.content} onChange={(event) => change({ content: event.target.value })} aria-label={`Anotação sobre ${title}`}
              placeholder="O que esta página diz para você?" className="block min-h-32 resize-none overflow-hidden" />
            <div className="mt-3 flex flex-wrap items-start justify-between gap-2">
              <Dictate area={area} write={(content) => change({ content })} />
              {note?.content && <Link href={`/anotacoes/${id}`} className="btn btn-quiet">Ver no caderno</Link>}
            </div>
          </>
        )}
      </section>
    </Context>
  );
}
