"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { deviceDictation, newRecognizer, pretendsToHear, speechText } from "@/lib/dictation";
import { canListen, listen } from "@/lib/own-listener";

const START_MS = 3000;
const QUIET_MS = 8000;

/** Botão Falar: escreve no campo o que a pessoa vai dizendo, onde o cursor estiver. */
export function Dictate({ area, write }: { area: RefObject<HTMLTextAreaElement | null>; write: (text: string) => void }) {
  const [state, setState] = useState<"off" | "on" | "ending">("off");
  const [message, setMessage] = useState<string>();
  const button = useRef<HTMLButtonElement>(null);
  /** Para de ouvir. Com `discard`, larga o que ainda não foi escrito. */
  const finish = useRef<(discard?: boolean) => void>(undefined);
  const latestWrite = useRef(write);
  useEffect(() => { latestWrite.current = write; });
  useEffect(() => () => finish.current?.(true), []);

  const start = useCallback(() => {
    const field = area.current;
    if (!field) return;
    setMessage(undefined);

    // Onde a fala entra: `written` é a frase atual, que ainda pode mudar.
    let before = "";
    let after = "";
    let written = "";
    const place = () => {
      const focused = document.activeElement === field;
      before = focused ? field.value.slice(0, field.selectionStart) : field.value;
      after = focused ? field.value.slice(field.selectionEnd) : "";
      written = "";
    };
    place();
    const say = (said: string) => {
      written = speechText(before, said);
      const text = before + written;
      flushSync(() => latestWrite.current(text + (after && written && !/^\s/.test(after) ? " " : "") + after));
      if (document.activeElement === field) field.setSelectionRange(text.length, text.length);
      // Escrevendo no fim, a tela acompanha o texto.
      if (!after) button.current?.scrollIntoView({ block: "nearest" });
    };
    const settle = () => {
      before += written;
      written = "";
    };
    const off = () => {
      finish.current = undefined;
      setState("off");
    };
    const giveUp = (reason: string) => {
      setMessage(`${reason} ${deviceDictation(navigator.userAgent)}`);
      field.focus();
    };

    /** Transcreve aqui mesmo, sem depender do serviço de voz do navegador. */
    const listenHere = () => {
      let skip = false;
      // Digitou no meio do ditado: a próxima frase entra onde o cursor ficou.
      const typed = () => {
        skip = Boolean(written);
        place();
      };
      const leave = () => {
        field.removeEventListener("input", typed);
        off();
      };
      field.addEventListener("input", typed);
      const stop = listen({
        onInfo: setMessage,
        onText: (text, done) => {
          if (!skip) say(text);
          if (!done) return;
          settle();
          skip = false;
        },
        onProblem: (reason) => { leave(); giveUp(reason); },
        onEnd: () => { leave(); setMessage(undefined); },
      });
      finish.current = (discard) => {
        if (discard) leave();
        else setState("ending");
        stop(discard);
      };
      setState("on");
    };

    const listenByBrowser = () => {
      let recognizer = newRecognizer();
      let quiet = 0;
      let started = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const stop = () => {
        clearTimeout(timer);
        field.removeEventListener("input", stop);
        if (recognizer) {
          recognizer.onstart = recognizer.onresult = recognizer.onerror = recognizer.onend = null;
          recognizer.abort();
        }
        recognizer = null;
        off();
      };
      const fail = (reason: string, own = false) => {
        stop();
        if (own && canListen(navigator.userAgent)) listenHere();
        else giveUp(reason);
      };
      const next = () => {
        const current = recognizer!;
        let heard = false;
        current.onstart = () => {
          if (started) return;
          started = true;
          clearTimeout(timer);
          setMessage("Ouvindo. Pode falar.");
          timer = setTimeout(() => setMessage(`Ainda não ouvi nada. Se não funcionar: ${deviceDictation(navigator.userAgent)}`), QUIET_MS);
        };
        current.onresult = ({ results }) => {
          const said = Array.from(results, (r) => r[0].transcript).join(" ");
          if (!said.trim()) return;
          heard = started = true;
          quiet = 0;
          clearTimeout(timer);
          setMessage("Ouvindo. Pode falar.");
          say(said);
        };
        current.onerror = ({ error }) => {
          if (error === "no-speech" || error === "aborted") return;
          if (error === "not-allowed") return fail("O microfone está bloqueado para o app. Libere nas permissões do navegador, ou use outro jeito.");
          if (error === "audio-capture") return fail("Não encontrei um microfone.");
          fail("Este navegador não consegue transcrever.", true);
        };
        // O navegador para sozinho nas pausas: começa de novo até a pessoa tocar em Parar.
        current.onend = () => {
          settle();
          if (!heard) quiet++;
          if (document.hidden) return stop();
          if (quiet >= 2) return fail("Não ouvi nada.");
          recognizer = newRecognizer();
          next();
        };
        try {
          current.start();
        } catch {
          fail("O microfone não ligou.", true);
        }
      };
      // Digitou no meio do ditado: a escrita à mão manda.
      field.addEventListener("input", stop);
      finish.current = stop;
      setState("on");
      setMessage("Ligando o microfone.");
      // Com a pergunta da permissão aberta o navegador também espera; só troca se já foi permitido.
      timer = setTimeout(async () => {
        const mic = await navigator.permissions?.query({ name: "microphone" as PermissionName }).catch(() => null);
        if (!started && recognizer && mic?.state === "granted") fail("O microfone não ligou.", true);
      }, START_MS);
      next();
    };

    if (canListen(navigator.userAgent) && (pretendsToHear(navigator.userAgent) || !newRecognizer())) listenHere();
    else if (newRecognizer()) listenByBrowser();
    else giveUp("Este navegador não ouve direto.");
  }, [area]);

  return (
    <div className="min-w-0">
      <button ref={button} type="button" aria-pressed={state === "on"} disabled={state === "ending"} className={`btn scroll-mb-32 ${state === "on" ? "btn-accent" : "border border-line"}`}
        // Mantém o cursor no texto: a fala entra onde ele está.
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => (state === "on" ? finish.current?.() : start())}>
        <svg aria-hidden viewBox="0 0 24 24" className={`mr-2 size-5 ${state === "on" ? "motion-safe:animate-pulse" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        {state === "on" ? "Parar" : "Falar"}
      </button>
      <p role="status" className={message ? "mt-2 text-sm text-soft" : "sr-only"}>{message}</p>
    </div>
  );
}
