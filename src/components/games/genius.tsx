"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { nextStep, stepTime } from "@/lib/games";
import { playNote, unlockSound } from "@/lib/sound";
import { vibrate } from "../swipe";
import { Score } from "./frame";
import { GENIUS, useSaved } from "./saved";

const PAD = [
  { name: "Verde", note: 392, off: "#14532d", on: "#4ade80", corner: "rounded-tl-[5rem]" },
  { name: "Vermelho", note: 330, off: "#6b1a1a", on: "#ff6b6b", corner: "rounded-tr-[5rem]" },
  { name: "Amarelo", note: 262, off: "#5f4a08", on: "#ffe066", corner: "rounded-bl-[5rem]" },
  { name: "Azul", note: 196, off: "#17356b", on: "#6ea8ff", corner: "rounded-br-[5rem]" },
];
type Phase = "inicio" | "ver" | "repetir" | "fim";

export function Genius() {
  const [{ best }, save] = useSaved("genius", GENIUS);
  const [sequence, setSequence] = useState<number[]>([]);
  const [phase, setPhase] = useState<Phase>("inicio");
  const [at, setAt] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const off = useRef<ReturnType<typeof setTimeout>>(undefined);
  const later = (work: () => void, ms: number) => { timers.current.push(setTimeout(work, ms)); };

  const flash = (pad: number, ms: number) => {
    setLit(pad);
    playNote(PAD[pad].note, ms);
    // A mesma cor duas vezes seguidas: o apagar da primeira não pode apagar a segunda.
    clearTimeout(off.current);
    off.current = setTimeout(() => setLit(null), ms);
    timers.current.push(off.current);
  };
  /** Mostra a sequência e devolve a vez. */
  const play = (steps: number[]) => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setLit(null);
    setSequence(steps);
    setAt(0);
    setPhase("ver");
    const time = stepTime(steps.length);
    steps.forEach((pad, i) => later(() => flash(pad, time), 600 + i * (time + 120)));
    later(() => setPhase("repetir"), 600 + steps.length * (time + 120));
  };
  const press = (pad: number) => {
    if (phase !== "repetir") return;
    vibrate(10);
    if (pad !== sequence[at]) {
      clearTimeout(off.current);
      setPhase("fim");
      setLit(sequence[at]);
      playNote(110, 700);
      save({ best: Math.max(best, sequence.length - 1) });
      return;
    }
    flash(pad, 220);
    if (at + 1 < sequence.length) return setAt(at + 1);
    setPhase("ver");
    save({ best: Math.max(best, sequence.length) });
    later(() => play(nextStep(sequence)), 650);
  };
  // Saiu do app no meio da sequência: ao voltar, mostra de novo.
  const onReturn = useEffectEvent(() => {
    if (phase !== "ver") return;
    if (document.visibilityState === "hidden") return timers.current.forEach(clearTimeout);
    play(at + 1 === sequence.length && at > 0 ? nextStep(sequence) : sequence);
  });
  useEffect(() => {
    const listener = () => onReturn();
    document.addEventListener("visibilitychange", listener);
    return () => document.removeEventListener("visibilitychange", listener);
  }, []);
  const start = () => { unlockSound(); play(nextStep([])); };

  const text = { inicio: "Toque em Começar", ver: "Olhe a sequência", repetir: `Sua vez: ${at + 1} de ${sequence.length}`, fim: `Era ${PAD[lit ?? 0].name.toLowerCase()}. Você acertou ${sequence.length - 1}.` }[phase];
  return (
    <>
      <Score items={[["Rodada", sequence.length], ["Recorde", best]]} />
      <p role="status" className="mb-4 text-lg">{text}</p>
      <div className="mx-auto grid aspect-square max-w-sm grid-cols-2 gap-3">
        {PAD.map((pad, i) => (
          <button key={pad.name} type="button" aria-label={pad.name} aria-disabled={phase !== "repetir"} onClick={() => press(i)}
            className={`touch-manipulation rounded-2xl ${pad.corner} transition-colors duration-75`}
            style={{ background: lit === i ? pad.on : pad.off, boxShadow: lit === i ? `0 0 2.500rem ${pad.on}80` : "none" }} />
        ))}
      </div>
      {(phase === "inicio" || phase === "fim") && <button type="button" className="btn btn-primary mt-6 min-h-13 w-full" onClick={start}>{phase === "fim" ? "Jogar de novo" : "Começar"}</button>}
    </>
  );
}
