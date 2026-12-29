"use client";

import Link from "next/link";
import { useState } from "react";
import { nextPhrase } from "@/lib/cheer";
import type { Act } from "@/lib/offline/act";
import { answerAct, REPLY, type Answer, type Asked } from "@/lib/answers";
import { isAnswered, queuedValue, run, useOutbox } from "@/lib/offline/outbox";
import { FocusMode } from "./focus-mode";
import { Swipe, vibrate } from "./swipe";

export type DeckItem = {
  key: string;
  title: string;
  note: string;
  late: boolean;
  /** Onde fazer isto no app, como abrir o capítulo do dia. */
  href?: string;
  action: Act;
  /** Já passou da hora: pergunta se foi feito. */
  ask?: Asked;
};

const FAILED = { error: "Não foi possível salvar. Tente de novo." };

/** Mostra uma pendência por vez. Direita conclui; esquerda passa para o fim da fila. */
export function FocusDeck({ items, name, finished, next }: { items: DeckItem[]; name: string; finished: boolean; next?: string }) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [gone, setGone] = useState<string[]>([]);
  const [skips, setSkips] = useState(0);
  const [nudge, setNudge] = useState<string>();
  const [last, setLast] = useState<{ item: DeckItem; text: string; answered?: boolean }>();
  const [more, setMore] = useState("");
  const [focus, setFocus] = useState<DeckItem>();
  const [error, setError] = useState<string>();

  const waiting = useOutbox().items;
  const pending = items.filter((i) => !gone.includes(i.key) && !queuedValue(waiting, i.action) && !(i.ask && isAnswered(waiting, answerAct(i.ask))));
  const queue = [
    ...pending.filter((i) => !skipped.includes(i.key)),
    ...skipped.flatMap((key) => pending.find((i) => i.key === key) ?? []),
  ];
  const [current, following] = queue;
  const open = Boolean(current) && more === current.key;
  const main = `btn press min-h-12 rounded-xl px-3 ${current?.ask ? "border border-ground/40" : "bg-ground text-ink"}`;

  async function complete(item: DeckItem, answer?: Answer) {
    vibrate(18);
    setError(undefined);
    setNudge(undefined);
    setGone((keys) => [...keys, item.key]);
    setLast({ item, text: answer ? REPLY[item.ask!.kind][answer] : `Concluído: ${item.title}`, answered: Boolean(answer) });
    const result = await (answer ? run(answerAct(item.ask!), answer) : run(item.action, true)).catch(() => FAILED);
    if (!result.error) return;
    setGone((keys) => keys.filter((k) => k !== item.key));
    setLast(undefined);
    setError(result.error);
  }

  async function undo({ item, answered }: { item: DeckItem; answered?: boolean }) {
    setLast(undefined);
    const result = await (answered ? run(answerAct(item.ask!), null) : run(item.action, false)).catch(() => FAILED);
    if (result.error) return setError(result.error);
    setGone((keys) => keys.filter((k) => k !== item.key));
  }

  function skip(item: DeckItem) {
    setSkips(skips + 1);
    setSkipped((keys) => [...keys.filter((k) => k !== item.key), item.key]);
    // A cada três adiadas, uma cutucada de leve.
    setNudge(following && (skips + 1) % 3 === 0 ? nextPhrase("adiou", name, following.title) : undefined);
  }

  return (
    <section aria-label="Agora" className="mt-6">
      {current ? (
        <div className="relative pb-3">
          {following && <div aria-hidden className="absolute inset-x-4 bottom-0 h-20 rounded-3xl bg-accent-dim" />}
          <Swipe key={current.key + skips} leave className="deck-card" right={{ label: "Concluir", run: () => complete(current) }}
            left={following && { label: "Depois", run: () => skip(current) }}>
            <article className="grid min-h-48 content-between gap-5 rounded-3xl bg-accent p-5 text-ground select-none">
              <div>
                <p className="flex items-baseline justify-between gap-3 text-sm font-medium">
                  <span>{current.ask ? "Já fez?" : current.late ? "Está atrasado" : "Agora"}</span>
                  {pending.length > 1 && <span>{pending.length} pendentes</span>}
                </p>
                <h2 className="mt-3 line-clamp-3 font-display text-3xl leading-tight font-semibold break-words">{current.title}</h2>
                <p className="mt-2">{current.note}</p>
              </div>
              {current.ask && (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Já fez?">
                  <button type="button" onClick={() => complete(current)} className="btn press min-h-12 flex-1 rounded-xl bg-ground px-3 text-ink">Feita</button>
                  <button type="button" onClick={() => complete(current, "esqueci")} className="btn press min-h-12 rounded-xl border border-ground/40 px-3">Esqueci</button>
                  <button type="button" aria-expanded={open} onClick={() => setMore(open ? "" : current.key)} className="btn press min-h-12 rounded-xl px-3">Outra opção</button>
                </div>
              )}
              {(!current.ask || open) && <div className="flex flex-wrap gap-2">
                {current.href
                  ? <Link href={current.href} className={`${main} flex-1`}>Ler agora</Link>
                  : <button type="button" onClick={() => setFocus(current)} className={`${main} flex-1`}>Focar nisto</button>}
                {current.ask
                  ? <button type="button" onClick={() => complete(current, "nao")} className="btn press min-h-12 rounded-xl border border-ground/40 px-3">{current.ask.kind === "tarefa" ? "Não vou fazer" : "Hoje não"}</button>
                  : <button type="button" onClick={() => complete(current)} className="btn press min-h-12 rounded-xl border border-ground/40 px-3">Concluir</button>}
                {following && <button type="button" onClick={() => skip(current)} className="btn press min-h-12 rounded-xl px-3">Depois</button>}
              </div>}
            </article>
          </Swipe>
        </div>
      ) : (
        <div className="deck-card rounded-3xl bg-surface p-6">
          <h2 className="font-display text-2xl font-semibold">{finished ? "Tudo feito por hoje" : "Nada para agora"}</h2>
          <p className="mt-1 text-soft">{finished ? "Pode descansar a cabeça." : next ? `A seguir: ${next}.` : "Se lembrar de algo, escreva aqui embaixo."}</p>
        </div>
      )}
      <div aria-live="polite">
        {nudge && <p className="mt-2 text-pretty text-accent">{nudge}</p>}
        {error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : last && (
          <p className="mt-2 flex items-center justify-between gap-3 text-sm text-soft">
            <span className="min-w-0 truncate">{last.text}</span>
            <button type="button" onClick={() => undo(last)} className="min-h-10 shrink-0 px-2 text-ink underline underline-offset-4">Desfazer</button>
          </p>
        )}
      </div>
      {focus && <FocusMode title={focus.title} onDone={() => complete(focus)} onClose={() => setFocus(undefined)} />}
    </section>
  );
}
