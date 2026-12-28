"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BOOKS, chapterHref, OLD_TESTAMENT_BOOKS } from "@/lib/bible";

const SHORT = ("Gn Êx Lv Nm Dt Js Jz Rt 1Sm 2Sm 1Rs 2Rs 1Cr 2Cr Ed Ne Et Jó Sl Pv Ec Ct Is Jr Lm Ez Dn Os Jl Am Ob Jn Mq Na Hc Sf Ag Zc Ml "
  + "Mt Mc Lc Jo At Rm 1Co 2Co Gl Ef Fp Cl 1Ts 2Ts 1Tm 2Tm Tt Fm Hb Tg 1Pe 2Pe 1Jo 2Jo 3Jo Jd Ap").split(" ");

/** Grupos de cada testamento: nome e último livro do grupo. */
const GROUPS = {
  antigo: [["Lei", 5], ["História", 17], ["Poesia e sabedoria", 22], ["Profetas maiores", 27], ["Profetas menores", 39]],
  novo: [["Evangelhos e Atos", 44], ["Cartas de Paulo", 57], ["Outras cartas e Apocalipse", 66]],
} as const;

type Tab = keyof typeof GROUPS | "marcados";

/** Estante: os livros em blocos, com o que já foi lido no plano. Tocar abre os capítulos. */
export function BibleShelf({ read, place, marks, children }: {
  /** Capítulos lidos no plano, por número do livro. */
  read: Record<number, number[]>;
  place: { book: number; chapter: number } | null;
  marks: number;
  /** Lista de versículos marcados. */
  children: ReactNode;
}) {
  const [tab, setTab] = useState<Tab>(place && place.book > OLD_TESTAMENT_BOOKS ? "novo" : "antigo");
  const [book, setBook] = useState<number>();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (book) dialog.current?.showModal();
  }, [book]);

  const tabs: [Tab, string][] = [["antigo", "Antigo"], ["novo", "Novo"], ["marcados", marks ? `Marcados (${marks})` : "Marcados"]];
  const done = (n: number) => read[n]?.length ?? 0;

  return (
    <section className="mt-9">
      <div role="group" aria-label="Parte da Bíblia" className="grid grid-cols-3 gap-1 rounded-xl bg-surface p-1">
        {tabs.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}
            className={`press min-h-11 rounded-lg px-1 ${tab === value ? "bg-raised font-medium text-ink" : "text-soft hover:text-ink"}`}>{label}</button>
        ))}
      </div>

      {tab === "marcados" ? <div className="mt-4">{children}</div> : GROUPS[tab].map(([name, last], g) => {
        const first = g ? GROUPS[tab][g - 1][1] : tab === "novo" ? OLD_TESTAMENT_BOOKS : 0;
        return (
          <div key={name} className="mt-6">
            <h2 className="font-medium text-soft">{name}</h2>
            <ul className="rise mt-2 grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">
              {Array.from({ length: last - first }, (_, i) => first + i + 1).map((n) => {
                const [title, chapters] = BOOKS[n - 1];
                const here = place?.book === n;
                return (
                  <li key={n}>
                    <button type="button" onClick={() => setBook(n)} aria-label={`${title}, ${chapters} ${chapters === 1 ? "capítulo" : "capítulos"}${done(n) ? `, ${done(n)} lidos` : ""}${here ? ", você parou aqui" : ""}`}
                      className={`press relative grid min-h-16 w-full content-center justify-items-center overflow-hidden rounded-xl px-1 hover:bg-raised ${here ? "bg-raised ring-1 ring-accent" : "bg-surface"}`}>
                      <span className={`font-display text-xl leading-tight font-semibold ${here ? "text-accent" : ""}`}>{SHORT[n - 1]}</span>
                      <span className="w-full truncate text-center text-[0.8125rem] text-soft">{title.replace("Tessalonicenses", "Tessalonic.")}</span>
                      {done(n) > 0 && <span aria-hidden className="absolute bottom-0 left-0 h-1 bg-accent" style={{ width: `${(done(n) / chapters) * 100}%` }} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      {book && (
        <dialog ref={dialog} className="sheet" aria-label={BOOKS[book - 1][0]} onClose={() => setBook(undefined)}
          onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-3xl font-semibold">{BOOKS[book - 1][0]}</h2>
              <p className="text-soft">{done(book) ? `${done(book)} de ${BOOKS[book - 1][1]} lidos no plano` : BOOKS[book - 1][1] === 1 ? "1 capítulo" : `${BOOKS[book - 1][1]} capítulos`}</p>
            </div>
            <button type="button" className="btn btn-quiet" onClick={() => dialog.current?.close()}>Fechar</button>
          </div>
          <ol className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2">
            {Array.from({ length: BOOKS[book - 1][1] }, (_, c) => c + 1).map((c) => {
              const isRead = read[book]?.includes(c);
              const here = place?.book === book && place.chapter === c;
              return (
                <li key={c}>
                  <Link href={chapterHref(book, c)} prefetch={false} aria-label={`${BOOKS[book - 1][0]} ${c}${isRead ? ", lido" : ""}`}
                    className={`press grid min-h-12 place-items-center rounded-lg font-display text-lg tabular-nums ${isRead ? "bg-accent text-ground" : "bg-raised"} ${here ? "ring-2 ring-ink" : ""}`}>{c}</Link>
                </li>
              );
            })}
          </ol>
        </dialog>
      )}
    </section>
  );
}
