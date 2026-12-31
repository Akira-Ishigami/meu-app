"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { DailyWord } from "@/lib/daily-word";
import { LOCK_AFTER_SECONDS, REST_AFTER_SECONDS } from "@/lib/lock-config";
import { clearUse, confirmPassword, lockIsOn, markUse, rememberLock, usedRecently } from "@/lib/offline/local-lock";
import { alarmOnScreen, videoOnScreen } from "@/lib/overlay";
import { isOffline, setOffline } from "@/lib/offline/outbox";
import { DailyWordGate } from "./daily-word";
import { clock, FocusContext } from "./focus-mode";
import { hideMoney } from "./year-income";
import { LockScreen } from "./lock-screen";
import { OfflineStatus } from "./offline-status";
import { RestScreen } from "./rest-screen";
import { TapEffects } from "./tap-effects";

const PING_EVERY_MS = 60_000;

function FocusLeft({ end }: { end: number }) {
  const [left, setLeft] = useState<number>();
  useEffect(() => {
    const timer = setInterval(() => setLeft(end - Date.now()), 500);
    return () => clearInterval(timer);
  }, [end]);
  if (left === undefined) return null;
  return <p role="timer" className="fixed inset-x-0 top-[calc(2rem+env(safe-area-inset-top))] text-center font-display text-2xl tabular-nums">Foco: {clock(left)}</p>;
}

/**
 * Bloqueia após um tempo sem uso, se a pessoa ligou o bloqueio, e esconde o conteúdo quando o app vai para segundo plano.
 * O conteúdo fica montado, só invisível, para não perder um formulário pela metade.
 */
export function AppLock({ lockOn, hasPasskey, words, name, children }: { lockOn: boolean; hasPasskey: boolean; words: DailyWord[]; name: string; children: ReactNode }) {
  const router = useRouter();
  // Quem lê um capítulo fica um bom tempo sem tocar na tela: ali o descanso não entra.
  const readingBible = usePathname().startsWith("/biblia/");
  const [locked, setLocked] = useState(false);
  const [focusEnd, setFocusEnd] = useState<number | null>(null);
  const [resting, setResting] = useState(false);
  const focusing = focusEnd !== null;
  const rest = useRef<HTMLDialogElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const lastUse = useRef(0);
  const lastPing = useRef(0);

  const cover = (hidden: boolean) => {
    if (content.current) content.current.style.visibility = hidden ? "hidden" : "";
  };

  // Sem internet, atualizar recarregaria a tela inteira e perderia o que está sendo digitado.
  const refresh = useCallback(() => { if (!isOffline()) router.refresh(); }, [router]);

  // O Claude e o iPhone gravam por fora: com o app na tela, pergunta se algo mudou e busca de novo.
  const mark = useRef<string>(undefined);
  const checkNews = useCallback(async () => {
    if (document.visibilityState !== "visible" || isOffline()) return;
    const response = await fetch("/api/novidades", { cache: "no-store" }).catch(() => null);
    if (!response?.ok) return;
    const { marca } = await response.json();
    if (mark.current !== undefined && mark.current !== marca) refresh();
    mark.current = marca;
  }, [refresh]);

  const lock = useCallback(() => {
    cover(true);
    setLocked(true);
    clearUse();
    hideMoney();
    fetch("/api/lock", { method: "DELETE" }).catch(() => {});
  }, []);

  /** Muito tempo parado: bloqueia ou, com o bloqueio desligado, só esconde os valores. */
  const expire = useCallback(() => {
    if (!lockIsOn()) return hideMoney();
    lock();
  }, [lock]);

  /** O servidor recusou: está bloqueado ou o login venceu. */
  const refused = useCallback(() => {
    if (lockIsOn()) lock();
    else router.push("/login");
  }, [lock, router]);

  // Na cópia guardada vale a última escolha feita com internet.
  const fromCopy = useRef(true);
  useEffect(() => {
    if (!fromCopy.current || !document.documentElement.dataset.offline) rememberLock(lockOn);
    fromCopy.current = false;
  }, [lockOn]);

  // Tela aberta da cópia guardada não passou pelo servidor: o bloqueio é conferido aqui.
  const checked = useRef(false);
  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    const root = document.documentElement;
    if (!root.dataset.offline) void confirmPassword().catch(console.error);
    else if (!usedRecently()) {
      cover(true);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- só o navegador sabe de onde a tela veio
      setLocked(true);
    }
    root.dataset.open = "true";
  }, []);

  useEffect(() => {
    if (locked) {
      dialog.current?.showModal();
      return;
    }
    lastUse.current = lastPing.current = Date.now();
    markUse();
    const idle = () => Date.now() - lastUse.current >= LOCK_AFTER_SECONDS * 1000;

    const onUse = () => {
      // Despertador e cabeceira ficam por cima de tudo; o bloqueio é conferido assim que eles fecham.
      if (alarmOnScreen()) return;
      if (idle()) {
        expire();
        if (lockIsOn()) return;
      }
      lastUse.current = Date.now();
      markUse();
      if (lastUse.current - lastPing.current < PING_EVERY_MS) return;
      lastPing.current = lastUse.current;
      fetch("/api/lock").then((r) => { setOffline(false); if (r.status === 401) refused(); }).catch(() => setOffline(true));
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") return cover(true);
      if (idle()) {
        if (lockIsOn() && alarmOnScreen()) return;
        expire();
        if (lockIsOn()) return;
      }
      cover(false);
      // Atualiza ao voltar, para não mostrar o dia de ontem.
      refresh();
    };
    const timer = setInterval(() => {
      void checkNews().catch(console.error);
      if (alarmOnScreen()) return;
      if (idle()) {
        expire();
        if (lockIsOn()) return;
      }
      // No modo foco o cronômetro continua na tela.
      if (!focusing && !readingBible && !videoOnScreen() && Date.now() - lastUse.current >= REST_AFTER_SECONDS * 1000) setResting(true);
    }, 5_000);
    const events = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
    events.forEach((name) => document.addEventListener(name, onUse, { passive: true }));
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      events.forEach((name) => document.removeEventListener(name, onUse));
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [locked, expire, refused, refresh, checkNews, focusing, readingBible]);

  // Ao bloquear, a data passa para dentro da tela de bloqueio e continua visível.
  useEffect(() => {
    if (resting && !locked) rest.current?.showModal();
  }, [resting, locked]);

  function wake() {
    setResting(false);
    // Pode ter virado o dia enquanto estava parado.
    if (!locked) refresh();
  }

  function unlock() {
    setLocked(false);
    cover(false);
    refresh();
  }

  return (
    <>
      <div ref={content}><FocusContext value={setFocusEnd}>{children}<OfflineStatus onLocked={refused} /><DailyWordGate words={words} name={name} locked={locked} /></FocusContext></div>
      <TapEffects />
      {resting && !locked && (
        <dialog ref={rest} aria-label="Data de hoje" className="focus-mode" onCancel={(event) => { event.preventDefault(); wake(); }}>
          <RestScreen onWake={wake} />
        </dialog>
      )}
      {locked && (
        <dialog
          ref={dialog}
          aria-label="App bloqueado"
          className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-ground text-ink"
          onCancel={(event) => event.preventDefault()}
          // O navegador pode fechar com Esc mesmo assim; reabre enquanto estiver bloqueado.
          onClose={(event) => event.currentTarget.showModal()}
        >
          {focusEnd !== null && <FocusLeft end={focusEnd} />}
          {resting ? <RestScreen onWake={wake} /> : <LockScreen hasPasskey={hasPasskey} onUnlock={unlock} />}
        </dialog>
      )}
    </>
  );
}
