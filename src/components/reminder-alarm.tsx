"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { dueItems, type AlarmItem } from "@/lib/alarm";
import { nextFrom, nextPhrase } from "@/lib/cheer";
import { nowLocal } from "@/lib/dates";
import { isQuiet, notifyPermission, phraseList, showDevice, type NotifySettings } from "@/lib/notify";
import { alarmOnScreen } from "@/lib/overlay";
import { playOnce } from "@/lib/sound";
import { answerAct, REPLY, type Answer, type Asked } from "@/lib/answers";
import { isAnswered, queuedValue, run, useOutbox } from "@/lib/offline/outbox";
import { useNow } from "./rest-screen";
import { actionOf } from "./ringer";

const SNOOZE = "meu-dia-lembrar-depois";

const read = (key: string) => (typeof window === "undefined" ? "" : localStorage.getItem(key) ?? "");

/** Com o app aberto, lembra na hora marcada e insiste no intervalo escolhido até a pessoa marcar. */
export function ReminderAlarm({ items, name, settings }: { items: AlarmItem[]; name: string; settings: NotifySettings }) {
  const minutes = settings.every_minutes;
  // Em Hoje, o cartão Agora já mostra o que está na hora; no meio de um jogo o cartão taparia as peças. Ali fica só o som.
  const path = usePathname();
  const soundOnly = path === "/" || path.startsWith("/jogos/");
  const now = useNow();
  const stamp = now && `${now.date} ${now.time}`;
  const waiting = useOutbox().items;
  const [snooze, setSnooze] = useState(() => read(SNOOZE));
  const [more, setMore] = useState("");
  const [done, setDone] = useState<string[]>([]);
  const [message, setMessage] = useState<{ text: string; error?: boolean; undo?: AlarmItem }>();
  const [title, setTitle] = useState("");
  const lastHead = useRef("");
  const shown = useRef(new Set<string>());
  const rung = useRef<{ keys: Set<string>; at: number } | null>(null);

  // Marcado aqui e desfeito em outra tela: a lista nova do servidor é que vale.
  const [seen, setSeen] = useState(items);
  if (seen !== items) {
    setSeen(items);
    setDone([]);
  }

  const due = now ? dueItems(items.filter((i) => i.date === now.date), now.time)
    .filter((i) => !done.includes(i.key) && !queuedValue(waiting, actionOf(i)) && !isAnswered(waiting, answerAct(i as Asked))) : [];
  const show = stamp !== null && due.length > 0 && stamp >= snooze;
  const current = due[0];
  const keys = due.map((i) => i.key).join(" ");

  const head = show ? current.key : "";
  const headTitle = show ? current.title : "";
  // O que toca como despertador já fez barulho na tela cheia.
  const loud = due.filter((i) => i.rings).map((i) => i.key).join(" ");
  useEffect(() => {
    if (!stamp) return;
    const list = keys ? keys.split(" ") : [];
    // O que já estava atrasado ao abrir aparece sem fazer barulho.
    rung.current ??= { keys: new Set(list), at: Date.now() };
    const { keys: known, at } = rung.current;
    const fresh = list.some((k) => !known.has(k) && !loud.split(" ").includes(k));
    const hidden = document.visibilityState === "hidden";
    const ring = Boolean(head) && !alarmOnScreen() && (!hidden || notifyPermission() === "granted") && (fresh || Date.now() - at >= minutes * 60_000);
    // Título novo a cada item e a cada vez que insiste.
    if (head && (ring || lastHead.current !== head)) {
      const own = phraseList(settings.phrases);
      const phrase = own.length ? nextFrom("minhas", own, name, headTitle) : nextPhrase(shown.current.has(head) ? "insiste" : "hora", name);
      setTitle(phrase);
      if (ring && hidden && !isQuiet(settings, stamp.slice(11))) void showDevice(settings.show_title ? headTitle : "Meu Dia", settings.show_title ? phrase : "Tem algo na hora.", "lembrete");
    }
    lastHead.current = head;
    if (head) shown.current.add(head);
    if (!ring) return;
    rung.current = { keys: new Set(list), at: Date.now() };
    if (hidden || isQuiet(settings, stamp.slice(11))) return;
    playOnce(settings.tone);
    navigator.vibrate?.([200, 100, 200]);
  }, [stamp, keys, head, headTitle, loud, name, minutes, settings]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(undefined), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  async function finish(item: AlarmItem) {
    navigator.vibrate?.(18);
    setDone((list) => [...list, item.key]);
    const result = await run(actionOf(item), true).catch(() => ({ error: "Não foi possível salvar. Tente de novo." }));
    if (!result.error) return;
    setDone((list) => list.filter((k) => k !== item.key));
    setMessage({ text: result.error, error: true });
  }

  function later() {
    const { date, time } = nowLocal(new Date(Date.now() + minutes * 60_000));
    localStorage.setItem(SNOOZE, `${date} ${time}`);
    setSnooze(`${date} ${time}`);
    // Quando voltar, toca de novo.
    if (rung.current) rung.current.at = 0;
  }

  async function answer(item: AlarmItem, value: Answer | null) {
    setDone((list) => (value ? [...list, item.key] : list.filter((k) => k !== item.key)));
    setMessage(value ? { text: REPLY[(item as Asked).kind][value], undo: item } : undefined);
    const result = await run(answerAct(item as Asked), value).catch(() => ({ error: "Não foi possível salvar. Tente de novo." }));
    if (!result.error) return;
    if (value) setDone((list) => list.filter((k) => k !== item.key));
    setMessage({ text: result.error, error: true });
  }

  if ((!show || soundOnly) && !message) return null;
  const quiet = "press min-h-11 rounded-xl px-3 text-sm";
  return (
    <div className={`alarm fixed inset-x-3 ${path === "/assistente" ? "top-[calc(0.75rem+env(safe-area-inset-top))]" : "alarm-low bottom-[calc(4.25rem+var(--dock)+env(safe-area-inset-bottom))] md:bottom-[calc(1rem+var(--dock))]"} z-20 mx-auto max-w-lg rounded-2xl border border-accent bg-raised p-4 shadow-xl shadow-black/50 md:left-60`} role="status">
      {message ? (
        <p className="flex items-center justify-between gap-3"><span className={message.error ? "text-danger" : ""}>{message.text}</span>
          {message.undo && <button type="button" className="min-h-11 px-2 underline underline-offset-4" onClick={() => answer(message.undo!, null)}>Desfazer</button>}</p>
      ) : (
        <>
          <p className="flex justify-between gap-3 text-sm text-accent"><span>{title}</span>{due.length > 1 && <span>mais {due.length - 1}</span>}</p>
          <p className="mt-1 font-display text-xl font-semibold break-words">{current.title}<span className="font-normal text-soft">, {current.time}. Já fez?</span></p>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Já fez?">
            <button type="button" onClick={() => finish(current)} className="btn btn-accent press min-h-11 flex-1">Feita</button>
            <button type="button" onClick={() => answer(current, "esqueci")} className={`${quiet} border border-line`}>Esqueci</button>
            <button type="button" aria-expanded={more === current.key} onClick={() => setMore(more === current.key ? "" : current.key)} className={`${quiet} text-soft`}>Outra opção</button>
          </div>
          {more === current.key && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" onClick={later} className={`${quiet} border border-line`}>Lembrar em {minutes} min</button>
              <button type="button" onClick={() => answer(current, "nao")} className={`${quiet} border border-line`}>{current.kind === "tarefa" ? "Não vou fazer" : "Hoje não"}</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
