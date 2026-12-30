"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { DailyWord } from "@/lib/daily-word";
import { formatDayMonth, formatWeekday, nowLocal } from "@/lib/dates";
import { greeting } from "@/lib/cheer";
import { readMarks } from "@/lib/actions/bible";
import { act } from "@/lib/offline/act";
import { usedRecently } from "@/lib/offline/local-lock";
import { alarmOnScreen } from "@/lib/overlay";
import { queuedItems, queuedValue, ready, run } from "@/lib/offline/outbox";
import { Dictate } from "./dictate";
import { vibrate } from "./swipe";

/** Aberta e ainda não fechada: se a tela recarregar no meio da leitura, a palavra volta. */
const READING = "meu-dia-palavra-aberta";
const SEEN = "meu-dia-palavra-dia";
const NOTED = "meu-dia-palavra-nota";
const OPEN = "palavra-do-dia";

const notedOn = (date: string): string | undefined => {
  try {
    const saved = JSON.parse(localStorage.getItem(NOTED) ?? "null");
    return saved?.date === date ? saved.id : undefined;
  } catch {
    return undefined;
  }
};

/** Palavra do dia: aparece sozinha uma vez por dia, no primeiro uso. */
export function DailyWordGate({ words, name, locked }: { words: DailyWord[]; name: string; locked: boolean }) {
  const [word, setWord] = useState<DailyWord>();
  const latest = useRef(words);
  useEffect(() => { latest.current = words; }, [words]);

  useEffect(() => {
    const show = () => {
      const { date } = nowLocal();
      localStorage.setItem(SEEN, date);
      const today = latest.current.find((w) => w.date === date);
      if (today) sessionStorage.setItem(READING, date);
      setWord(today);
    };
    // Aberto da cópia guardada, o app ainda vai pedir o desbloqueio: a palavra vem depois dele.
    const willLock = Boolean(document.documentElement.dataset.offline) && !usedRecently();
    const isNew = () => localStorage.getItem(SEEN) !== nowLocal().date;
    if (!locked && !willLock && (isNew() || sessionStorage.getItem(READING) === nowLocal().date)) show();
    // No celular o app costuma voltar de onde parou, sem abrir de novo. Não interrompe um formulário aberto.
    const onBack = () => {
      if (document.visibilityState === "visible" && !locked && usedRecently() && isNew() && !alarmOnScreen() && !document.querySelector("dialog.sheet[open]")) show();
    };
    window.addEventListener(OPEN, show);
    document.addEventListener("visibilitychange", onBack);
    return () => {
      window.removeEventListener(OPEN, show);
      document.removeEventListener("visibilitychange", onBack);
    };
  }, [locked]);

  return word && <WordScreen key={word.date} word={word} name={name} onClose={() => { sessionStorage.removeItem(READING); setWord(undefined); }} />;
}

function WordScreen({ word, name, onClose }: { word: DailyWord; name: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [writing, setWriting] = useState(false);
  const [noteId, setNoteId] = useState(() => notedOn(word.date));
  const [text, setText] = useState("");
  const [marks, setMarks] = useState({ text: false, page: false });
  const area = useRef<HTMLTextAreaElement>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    dialog.current?.focus();
  }, []);

  // O que já foi marcado, na Bíblia ou aqui. Sem internet, vale o que está esperando para ser enviado.
  useEffect(() => {
    let left = false;
    void (async () => {
      const [saved] = await Promise.all([readMarks(word.book, word.chapter, word.verses).catch(() => ({ text: false, page: false })), ready()]);
      const items = queuedItems();
      const texts = word.verses.map((v) => queuedValue(items, act("setVerseMarked", word.book, word.chapter, v)) ?? saved.text);
      if (!left) setMarks({ text: texts.every(Boolean), page: queuedValue(items, act("setPageMarked", word.book, word.chapter)) ?? saved.page });
    })();
    return () => { left = true; };
  }, [word]);

  async function mark(kind: "text" | "page") {
    vibrate(12);
    const on = !marks[kind];
    setMarks((m) => ({ ...m, [kind]: on }));
    const actions = kind === "page" ? [act("setPageMarked", word.book, word.chapter)] : word.verses.map((v) => act("setVerseMarked", word.book, word.chapter, v));
    for (const action of actions) {
      const { error } = await run(action, on).catch(() => ({ error: "Não foi possível marcar. Tente de novo." }));
      if (!error) continue;
      setMarks((m) => ({ ...m, [kind]: !on }));
      return setMessage({ text: error, error: true });
    }
  }

  async function save() {
    setSaving(true);
    setMessage(undefined);
    const id = crypto.randomUUID();
    const content = `${word.verse}\n${word.passage}\n\n${text.trim()}`;
    const result = await run(act("saveNote", id, { title: `${word.word}, ${word.passage}`, content, tags: "palavra do dia", create: true }))
      .catch(() => ({ error: "A anotação não foi salva. Tente de novo.", queued: false }));
    setSaving(false);
    if (result.error) return setMessage({ text: result.error, error: true });
    localStorage.setItem(NOTED, JSON.stringify({ date: word.date, id }));
    setNoteId(id);
    setWriting(false);
    setMessage({ text: result.queued ? "Guardada no aparelho. Vai para o caderno quando a internet voltar." : "Guardada no seu caderno." });
  }

  const other = "btn min-h-13 border border-line";
  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby="palavra-do-dia"
      className="focus-mode word-screen"
      // Com texto escrito, o voltar do celular não joga a anotação fora.
      onCancel={(event) => { if (writing && text.trim()) event.preventDefault(); }}
      onClose={onClose}
    >
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-6 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="word-rise my-auto">
          {name && <p className="mb-1 text-lg">{greeting(nowLocal().time)}, {name}</p>}
          <p className="text-soft">Palavra do dia, <span>{formatWeekday(word.date)}, {formatDayMonth(word.date)}</span></p>
          <h2 id="palavra-do-dia" className="word-title mt-2 font-display text-accent">{word.word}</h2>
          <blockquote className="read-font mt-6 text-xl leading-relaxed text-pretty">{marks.text ? <mark className="marker">{word.verse}</mark> : word.verse}</blockquote>
          <p className="mt-2 font-medium text-accent">{word.passage}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {([["text", "Marca-texto"], ["page", "Marca-página"]] as const).map(([kind, label]) => (
              <button key={kind} type="button" aria-pressed={marks[kind]} className={`btn px-4 ${marks[kind] ? "btn-accent" : "border border-line"}`} onClick={() => mark(kind)}>{label}</button>
            ))}
          </div>
          <p className="read-font mt-6 leading-relaxed text-soft text-pretty">{word.meaning}</p>
          <div className="mt-6 rounded-2xl bg-surface p-4">
            <p className="text-sm font-medium text-accent">Para hoje</p>
            <p className="read-font mt-1 leading-relaxed text-pretty">{word.today}</p>
          </div>
          {writing && (
            <div className="mt-6">
              <textarea ref={area} value={text} onChange={(event) => setText(event.target.value)} rows={4} autoFocus aria-label="Sua anotação" placeholder="O que esta palavra diz para você?" />
              <div className="mt-2"><Dictate area={area} write={setText} /></div>
            </div>
          )}
          {message && <p role={message.error ? "alert" : "status"} className={`mt-4 ${message.error ? "text-danger" : "text-accent"}`}>{message.text}</p>}
        </div>
        <div className="word-rise mt-8 grid grid-cols-2 gap-3">
          {writing ? (
            <>
              <button type="button" className={other} onClick={() => setWriting(false)}>Voltar</button>
              <button type="button" className="btn btn-accent min-h-13" disabled={saving || !text.trim()} onClick={save}>{saving ? "Salvando..." : "Salvar no caderno"}</button>
            </>
          ) : (
            <>
              <Link href={word.href} className={other} onClick={() => dialog.current?.close()}>Ler na Bíblia</Link>
              {noteId ? <Link href={`/anotacoes/nova?folha=${noteId}`} className={other} onClick={() => dialog.current?.close()}>Ver anotação</Link>
                : <button type="button" className={other} onClick={() => setWriting(true)}>Escrever</button>}
              <button type="button" className="btn btn-accent col-span-2 min-h-14 text-lg" onClick={() => dialog.current?.close()}>Começar o dia</button>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

/** Abre a palavra do dia de novo, a qualquer hora. */
export function DailyWordButton({ className, children }: { className?: string; children: ReactNode }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN))}>{children}</button>;
}
