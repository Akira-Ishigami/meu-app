"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { deviceDictation, newRecognizer, speechText } from "@/lib/dictation";

const QUIET_MS = 8000;

/** Botão Falar: escreve no campo o que a pessoa vai dizendo, onde o cursor estiver. */
export function Dictate({ area, write }: { area: RefObject<HTMLTextAreaElement | null>; write: (text: string) => void }) {
  const [on, setOn] = useState(false);
  const [message, setMessage] = useState<string>();
  const button = useRef<HTMLButtonElement>(null);
  const finish = useRef<() => void>(undefined);
  const latestWrite = useRef(write);
  useEffect(() => { latestWrite.current = write; });
  useEffect(() => () => finish.current?.(), []);

  const start = useCallback(() => {
    const field = area.current;
    if (!field) return;
    setMessage(undefined);
    const focused = document.activeElement === field;
    let before = focused ? field.value.slice(0, field.selectionStart) : field.value;
    const after = focused ? field.value.slice(field.selectionEnd) : "";
    let written = "";
    let quiet = 0;
    let recognizer = newRecognizer();

    const giveUp = (reason: string) => {
      setMessage(`${reason} ${deviceDictation(navigator.userAgent)}`);
      field.focus();
    };
    if (!recognizer) return giveUp("Este navegador não ouve direto.");

    let timer: ReturnType<typeof setTimeout>;
    const watch = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setMessage(`Ainda não ouvi nada. Se não funcionar: ${deviceDictation(navigator.userAgent)}`), QUIET_MS);
    };
    const stop = () => {
      clearTimeout(timer);
      field.removeEventListener("input", stop);
      if (recognizer) {
        recognizer.onresult = recognizer.onerror = recognizer.onend = null;
        recognizer.abort();
      }
      recognizer = null;
      finish.current = undefined;
      setOn(false);
    };

    const listen = () => {
      const current = recognizer!;
      let heard = false;
      current.onresult = ({ results }) => {
        const said = Array.from(results, (r) => r[0].transcript).join(" ");
        if (!said.trim()) return;
        heard = true;
        quiet = 0;
        clearTimeout(timer);
        written = speechText(before, said);
        const text = before + written;
        flushSync(() => {
          setMessage(undefined);
          latestWrite.current(text + (after && !/^\s/.test(after) ? " " : "") + after);
        });
        if (document.activeElement === field) field.setSelectionRange(text.length, text.length);
        // Escrevendo no fim, a tela acompanha o texto.
        if (!after) button.current?.scrollIntoView({ block: "nearest" });
      };
      current.onerror = ({ error }) => {
        if (error === "no-speech" || error === "aborted") return;
        stop();
        giveUp(error === "not-allowed" ? "O microfone está bloqueado para o app. Libere nas permissões do navegador, ou use outro jeito."
          : error === "audio-capture" ? "Não encontrei um microfone." : "Este navegador não consegue transcrever.");
      };
      // O navegador para sozinho nas pausas: começa de novo até a pessoa tocar em Parar.
      current.onend = () => {
        before += written;
        written = "";
        if (!heard) quiet++;
        if (document.hidden) return stop();
        if (quiet >= 2) {
          stop();
          return giveUp("Não ouvi nada.");
        }
        recognizer = newRecognizer();
        listen();
      };
      try {
        current.start();
      } catch {
        stop();
        giveUp("O microfone não ligou.");
      }
    };

    // Digitou no meio do ditado: a escrita à mão manda.
    field.addEventListener("input", stop);
    finish.current = stop;
    setOn(true);
    watch();
    listen();
  }, [area]);

  return (
    <div className="min-w-0">
      <button ref={button} type="button" aria-pressed={on} className={`btn scroll-mb-32 ${on ? "btn-accent" : "border border-line"}`}
        // Mantém o cursor no texto: a fala entra onde ele está.
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => (on ? finish.current?.() : start())}>
        <svg aria-hidden viewBox="0 0 24 24" className={`mr-2 size-5 ${on ? "motion-safe:animate-pulse" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        {on ? "Parar" : "Falar"}
      </button>
      <p role="status" className={message || on ? "mt-2 text-sm text-soft" : "sr-only"}>{message ?? (on ? "Ouvindo. Pode falar." : "")}</p>
    </div>
  );
}
