"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { beep } from "@/lib/beep";
import { vibrate } from "./swipe";

/** Fim do foco em andamento, para a tela de bloqueio continuar mostrando o tempo. */
export const FocusContext = createContext<(end: number | null) => void>(() => {});

export const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};

const OPTIONS = [10, 25, 45];
const RADIUS = 46;
const endIn = (ms: number) => Date.now() + ms;

/** Uma coisa só na tela, com tempo marcado. */
export function FocusMode({ title, onDone, onClose }: { title: string; onDone: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const announce = useContext(FocusContext);
  const [total, setTotal] = useState(0);
  const [end, setEnd] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const running = end !== null;
  const finished = total > 0 && !running && left <= 0;

  useEffect(() => {
    dialog.current?.showModal();
    return () => { announce(null); audio.current?.close().catch(() => {}); };
  }, [announce]);

  useEffect(() => {
    announce(end);
    if (end === null) return;
    // Mantém a tela acesa, quando o aparelho permite.
    let screen: WakeLockSentinel | undefined;
    let stopped = false;
    navigator.wakeLock?.request("screen").then((s) => { if (stopped) s.release(); else screen = s; }).catch(() => {});
    const timer = setInterval(() => {
      const remaining = end - Date.now();
      setLeft(remaining);
      if (remaining > 0) return;
      setEnd(null);
      beep(audio.current);
      navigator.vibrate?.([200, 100, 200, 100, 200]);
    }, 250);
    return () => { stopped = true; clearInterval(timer); screen?.release().catch(() => {}); };
  }, [end, announce]);

  function start(minutes: number) {
    // O navegador só libera som a partir de um toque.
    try { audio.current ??= new AudioContext(); } catch { /* sem som */ }
    vibrate(12);
    setTotal(minutes * 60_000);
    setLeft(minutes * 60_000);
    setEnd(endIn(minutes * 60_000));
  }

  return (
    <dialog ref={dialog} aria-label="Modo foco" onClose={onClose} className="focus-mode">
      <div className="mx-auto flex min-h-full max-w-sm flex-col items-center justify-center gap-8 px-6 py-10 text-center">
        <h2 className="font-display text-3xl leading-tight font-semibold break-words">{title}</h2>
        {total === 0 ? (
          <>
            <p className="text-soft">Só isto, nada mais. Por quanto tempo?</p>
            <div className="grid w-full grid-cols-3 gap-3">
              {OPTIONS.map((m) => (
                <button key={m} type="button" onClick={() => start(m)} className="press grid gap-1 rounded-2xl bg-raised py-6">
                  <span className="font-display text-4xl font-semibold">{m}</span><span className="text-sm text-soft">minutos</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="relative grid size-64 place-items-center">
              <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="4" aria-hidden>
                <circle cx="50" cy="50" r={RADIUS} className="stroke-raised" />
                <circle cx="50" cy="50" r={RADIUS} pathLength={100} strokeLinecap="round" className={`stroke-accent ${left > 0 ? "" : "opacity-0"}`}
                  strokeDasharray={`${Math.max(0, (left / total) * 100)} 100`} />
              </svg>
              <span role="timer" className={`font-display text-6xl font-semibold tabular-nums ${running || finished ? "" : "text-soft"}`}>{clock(left)}</span>
            </div>
            <p role="status" className="min-h-6 text-soft">{finished ? "Tempo encerrado. Conseguiu terminar?" : running ? "" : "Pausado"}</p>
          </>
        )}
        <div className="grid w-full gap-2">
          {total > 0 && <button type="button" className="btn btn-accent min-h-13" onClick={() => { onDone(); dialog.current?.close(); }}>Terminei</button>}
          {running && <button type="button" className="btn border border-line" onClick={() => { setLeft(end - Date.now()); setEnd(null); }}>Pausar</button>}
          {total > 0 && !running && !finished && <button type="button" className="btn border border-line" onClick={() => setEnd(endIn(left))}>Continuar</button>}
          {finished && <button type="button" className="btn border border-line" onClick={() => start(5)}>Mais 5 minutos</button>}
          <button type="button" className="btn btn-quiet" onClick={() => dialog.current?.close()}>{total > 0 ? "Sair do foco" : "Agora não"}</button>
        </div>
      </div>
    </dialog>
  );
}
