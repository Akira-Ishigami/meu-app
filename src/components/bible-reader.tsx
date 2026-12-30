"use client";

import { useEffect, useOptimistic, useState, useSyncExternalStore, useTransition } from "react";
import { act } from "@/lib/offline/act";
import { queuedValue, run, useOutbox } from "@/lib/offline/outbox";
import { showVerse } from "@/lib/show-verse";
import { FONTS, PAGES, pageColor, readingFont, setPageColor, setReadingFont, subscribeLook, type PageColor, type ReadingFont } from "@/lib/reading-look";
import { usePageNotes } from "./page-notes";
import { vibrate } from "./swipe";

const SIZES = [1, 1.15, 1.3, 1.5, 1.75];
const DEFAULT_SIZE = 1;
const KEY = "biblia-letra";

// O tamanho da letra fica no aparelho: celular e computador pedem tamanhos diferentes.
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const readSize = () => {
  const saved = Number(localStorage.getItem(KEY) ?? DEFAULT_SIZE);
  return saved in SIZES ? saved : DEFAULT_SIZE;
};
const writeSize = (size: number) => {
  localStorage.setItem(KEY, String(size));
  listeners.forEach((listener) => listener());
};

const choice = (on: boolean) => `press min-h-12 rounded-lg border px-1 ${on ? "border-accent ring-2 ring-accent" : "border-line"}`;

/** Abre no próprio lugar, para ver o texto mudar enquanto escolhe. */
function LookPanel({ size }: { size: number }) {
  const page = useSyncExternalStore(subscribeLook, pageColor, () => "amarela");
  const font = useSyncExternalStore(subscribeLook, readingFont, () => "arial");
  const step = "btn min-h-12 border border-line";
  return (
    <div id="aparencia" className="mb-5 grid gap-4 rounded-2xl bg-surface p-4">
      <fieldset>
        <legend className="mb-2 text-sm text-soft">Cor da página</legend>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(PAGES).map(([key, label]) => (
            <button key={key} type="button" data-pagina={key} aria-pressed={page === key} className={`swatch ${choice(page === key)}`} onClick={() => setPageColor(key as PageColor)}>{label}</button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm text-soft">Letra</legend>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(FONTS).map(([key, label]) => (
            <button key={key} type="button" data-letra={key} aria-pressed={font === key} className={`read-font ${choice(font === key)}`} onClick={() => setReadingFont(key as ReadingFont)}>{label}</button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm text-soft">Tamanho</legend>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={step} aria-label="Diminuir letra" disabled={size === 0} onClick={() => writeSize(size - 1)}><span className="text-sm">A</span></button>
          <button type="button" className={step} aria-label="Aumentar letra" disabled={size === SIZES.length - 1} onClick={() => writeSize(size + 1)}><span className="text-xl">A</span></button>
        </div>
      </fieldset>
    </div>
  );
}

export function BibleReader({ title, book, chapter, heading, verses, marked }: {
  title: string;
  book: number;
  chapter: number;
  heading?: string;
  verses: string[];
  marked: number[];
}) {
  const size = useSyncExternalStore(subscribe, readSize, () => DEFAULT_SIZE);
  const [open, setOpen] = useState<number>();
  const [choosing, setChoosing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string>();
  const [, startTransition] = useTransition();
  const page = usePageNotes();
  const waiting = useOutbox().items;
  const current = waiting.some((q) => q.name === "setVerseMarked")
    ? verses.map((_, i) => i + 1).filter((v) => queuedValue(waiting, act("setVerseMarked", book, chapter, v)) ?? marked.includes(v)) : marked;
  const [marks, toggle] = useOptimistic(current, (list, verse: number) =>
    list.includes(verse) ? list.filter((v) => v !== verse) : [...list, verse]);

  useEffect(() => {
    run(act("savePosition", book, chapter)).catch(() => {});
  }, [book, chapter]);

  // Link direto para um versículo: rola até ele depois que a letra escolhida já foi aplicada.
  useEffect(() => {
    const linked = Number(/^#v(\d+)$/.exec(location.hash)?.[1]);
    if (!linked) return;
    // A letra salva no aparelho entra logo depois da montagem e muda a altura do texto.
    const frame = requestAnimationFrame(() => showVerse(linked));
    return () => cancelAnimationFrame(frame);
  }, []);

  const mark = (verse: number) =>
    startTransition(async () => {
      vibrate(12);
      const on = !marks.includes(verse);
      toggle(verse);
      setOpen(undefined);
      const result = await run(act("setVerseMarked", book, chapter, verse), on).catch(() => ({ error: "Não foi possível salvar. Tente de novo." }));
      setError(result.error);
    });

  const copy = async (verse: number) => {
    try {
      await navigator.clipboard.writeText(`"${verses[verse - 1]}" ${title}:${verse} (Bíblia Livre)`);
      setCopied(true);
    } catch {
      setError("Não foi possível copiar.");
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2 px-2 md:px-0">
        <button type="button" className={`btn px-2.5 text-sm ${page.marked ? "btn-accent" : "border border-line"}`} aria-pressed={page.marked} onClick={page.toggle}>Marca-página</button>
        <button type="button" className="btn border border-line px-2.5 text-sm" onClick={() => page.write()}>Escrever</button>
        <button type="button" className="btn btn-quiet border border-line px-2.5 text-sm" aria-expanded={choosing} aria-controls="aparencia" onClick={() => setChoosing(!choosing)}>{choosing ? "Pronto" : "Página e letra"}</button>
        <p className="w-full text-sm text-soft">Toque no versículo para passar o marca-texto, escrever ou copiar.</p>
      </div>
      {choosing && <LookPanel size={size} />}
      {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
      <div style={{ fontSize: `${SIZES[size]}rem` }} className="reading read-font leading-[1.7]">
        {page.marked && <span aria-hidden className="page-ribbon" />}
        {heading && <p className="mb-3 text-[0.9em] text-soft italic">{heading}</p>}
        <ol>
          {verses.map((text, i) => {
            const verse = i + 1;
            const on = marks.includes(verse);
            if (!text) return <li key={verse} id={`v${verse}`} className="py-1 text-[0.85em] text-soft">{verse}. Esta tradução não traz este versículo.</li>;
            return (
              <li key={verse} id={`v${verse}`} className="verse">
                <button type="button" aria-expanded={open === verse} aria-label={`Versículo ${verse}${on ? ", marcado" : ""}: ${text}`}
                  onClick={() => { setCopied(false); setOpen(open === verse ? undefined : verse); }}
                  className={`block w-full rounded-lg px-2 py-1 text-left ${open === verse ? "bg-raised" : ""}`}>
                  <span className="mr-2 text-[0.7em] font-semibold tabular-nums text-accent">{verse}</span>{on ? <mark className="marker">{text}</mark> : text}
                </button>
                {open === verse && (
                  <div className="flex flex-wrap gap-2 px-2 py-2 text-base">
                    <button type="button" className="btn btn-primary" onClick={() => mark(verse)}>{on ? "Tirar marca-texto" : "Marca-texto"}</button>
                    <button type="button" className="btn border border-line" onClick={() => { setOpen(undefined); page.write(verse); }}>Escrever</button>
                    <button type="button" className="btn border border-line" onClick={() => copy(verse)}>{copied ? "Copiado" : "Copiar"}</button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
