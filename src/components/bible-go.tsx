"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { verseCount } from "@/data/versiculos";
import { BOOKS, chapterHref, OLD_TESTAMENT_BOOKS } from "@/lib/bible";
import { showVerse } from "@/lib/show-verse";

const numbers = (total: number) => Array.from({ length: total }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>);
const books = (from: number, to: number) => BOOKS.slice(from, to).map(([name], i) => <option key={name} value={from + i + 1}>{name}</option>);

/** Vai direto a um trecho: livro, capítulo e, se quiser, versículo. */
export function BibleGo({ book: openBook = 1, chapter: openChapter = 1, here = false }: { book?: number; chapter?: number; /** Este capítulo já está na tela. */ here?: boolean }) {
  const router = useRouter();
  const [book, setBook] = useState(openBook);
  const [chapter, setChapter] = useState(openChapter);
  const [verse, setVerse] = useState(0);
  const label = "grid min-w-0 gap-1 text-sm text-soft";
  const select = "min-w-0 px-2 text-base text-ink";
  return (
    <form role="search" aria-label="Ir para um trecho" className="mb-4 grid grid-cols-[1fr_1fr_auto] items-end gap-2 min-[22.5rem]:grid-cols-[minmax(0,1fr)_4.25rem_4.25rem_auto]"
      onSubmit={(event) => {
        event.preventDefault();
        if (!here || book !== openBook || chapter !== openChapter) router.push(chapterHref(book, chapter, verse || undefined));
        else if (verse) showVerse(verse);
        else window.scrollTo({ top: 0 });
      }}>
      <label className={`${label} col-span-3 min-[22.5rem]:col-span-1`}>Livro
        <select className={select} value={book} onChange={(event) => { setBook(Number(event.target.value)); setChapter(1); setVerse(0); }}>
          <optgroup label="Antigo Testamento">{books(0, OLD_TESTAMENT_BOOKS)}</optgroup>
          <optgroup label="Novo Testamento">{books(OLD_TESTAMENT_BOOKS, BOOKS.length)}</optgroup>
        </select>
      </label>
      <label className={label}>Capítulo
        <select className={select} value={chapter} onChange={(event) => { setChapter(Number(event.target.value)); setVerse(0); }}>{numbers(BOOKS[book - 1][1])}</select>
      </label>
      <label className={label}>Versículo
        <select className={select} value={verse} onChange={(event) => setVerse(Number(event.target.value))}><option value={0} aria-label="Todos">–</option>{numbers(verseCount(book, chapter))}</select>
      </label>
      <button className="btn btn-primary px-4">Ir</button>
    </form>
  );
}
