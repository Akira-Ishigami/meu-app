"use client";

import Link from "next/link";
import { pageOfNote } from "@/lib/bible";
import { noteArgs, useOutbox } from "@/lib/offline/outbox";

/** Folhas novas que ainda não foram enviadas: aparecem no começo do índice. */
export function PendingNotes({ known }: { known: string[] }) {
  const notes = useOutbox().items.filter((q) => q.name === "saveNote" && !known.includes(noteArgs(q)[0])
    && (noteArgs(q)[1].content.trim() || !pageOfNote(noteArgs(q)[0])));
  return notes.map((q) => {
    const [id, note] = noteArgs(q);
    return (
      <p key={q.seq}>
        {/* Endereço completo: sem internet, a tela vem da cópia guardada. */}
        <Link href={`/anotacoes/nova?folha=${id}`} prefetch={false} className="block h-16">
          <span className="on-rule block h-8 truncate">{note.title || note.content}</span>
          <span className="on-rule block h-8 text-lg text-[var(--paper-soft)]">Só neste aparelho, por enquanto</span>
        </Link>
      </p>
    );
  });
}
