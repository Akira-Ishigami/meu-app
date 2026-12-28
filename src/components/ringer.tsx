"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { AlarmItem } from "@/lib/alarm";
import { firstName, greeting } from "@/lib/cheer";
import { addDays, nowLocal } from "@/lib/dates";
import { showDevice } from "@/lib/notify";
import { hushMusic } from "@/lib/player";
import { act } from "@/lib/offline/act";
import { lockIsOn } from "@/lib/offline/local-lock";
import { isOffline, run } from "@/lib/offline/outbox";
import { alarmRings, dueRing, QUESTIONS, question, type Alarm, type Ring, type RingState } from "@/lib/ring";
import { ringLoud, soundReady, unlockSound } from "@/lib/sound";
import { useNow } from "./rest-screen";

const STATE = "meu-dia-despertador";
const TEST = "testar-despertador";
export const testRing = (ring: Ring) => window.dispatchEvent(new CustomEvent(TEST, { detail: { ...ring, key: "teste" } }));

function readState(): RingState {
  const empty = { stopped: [], snooze: {} };
  if (typeof window === "undefined") return empty;
  try { return { ...empty, ...JSON.parse(localStorage.getItem(STATE) ?? "{}") }; } catch { return empty; }
}

export const actionOf = (i: Pick<AlarmItem, "kind" | "id" | "date">) =>
  i.kind === "tarefa" ? act("setTaskDone", i.id) : i.kind === "leitura" ? act("setDayRead", i.id) : act("setReminderDone", i.id, i.date);

/** Toca os despertadores e as atividades marcadas, em tela cheia, enquanto o app está aberto. */
export function Ringer({ alarms, entries, name, minutes, showTitle }: {
  alarms: Alarm[]; entries: Ring[]; name: string; minutes: number; showTitle: boolean;
}) {
  const router = useRouter();
  const now = useNow();
  const today = now?.date;
  const [state, setState] = useState(readState);
  const [test, setTest] = useState<Ring>();
  const [awake, setAwake] = useState(false);

  useEffect(() => {
    const onTest = (event: Event) => setTest((event as CustomEvent<Ring>).detail);
    addEventListener("pointerdown", unlockSound);
    addEventListener(TEST, onTest);
    return () => { removeEventListener("pointerdown", unlockSound); removeEventListener(TEST, onTest); };
  }, []);

  // O app pode ficar aberto a noite toda: na virada do dia busca as atividades novas.
  const day = useRef(today);
  useEffect(() => {
    if (day.current && today && day.current !== today && !isOffline()) router.refresh();
    day.current = today;
  }, [today, router]);

  const due = now ? dueRing([...alarmRings(alarms, [addDays(now.date, -1), now.date]), ...entries], state, Date.parse(`${now.date}T${now.time}:00-04:00`)) : undefined;
  const ring = test ?? due;

  function save(change: (s: RingState) => RingState) {
    const next = change(readState());
    localStorage.setItem(STATE, JSON.stringify(next));
    setState(next);
  }
  function stop(r: Ring) {
    if (r.kind === "acordar") setAwake(true);
    if (r.key === "teste") return setTest(undefined);
    // Guarda só os mais recentes.
    save((s) => ({ stopped: [...s.stopped, r.key].slice(-40), snooze: {} }));
  }
  function later(r: Ring) {
    if (r.key === "teste") return setTest(undefined);
    save((s) => ({ ...s, snooze: { ...s.snooze, [r.key]: Date.now() + minutes * 60_000 } }));
  }
  function finish(r: Ring) {
    stop(r);
    // Se não salvar, o lembrete comum continua insistindo.
    if (r.entry && r.key !== "teste") void run(actionOf(r.entry), true).catch(console.error);
  }

  if (ring) return <Ringing key={ring.key} ring={ring} name={name} minutes={minutes} showTitle={showTitle} onStop={() => stop(ring)} onLater={() => later(ring)} onDone={() => finish(ring)} />;
  return awake ? <Awake name={name} onClose={() => setAwake(false)} /> : null;
}

function useModal() {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return {
    ref: dialog,
    onCancel: (event: { preventDefault: () => void }) => event.preventDefault(),
    // O navegador pode fechar com Esc mesmo assim; reabre enquanto estiver tocando.
    onClose: () => dialog.current?.showModal(),
  };
}

const page = "mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[calc(2rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]";

function Ringing({ ring, name, minutes, showTitle, onStop, onLater, onDone }: {
  ring: Ring; name: string; minutes: number; showTitle: boolean; onStop: () => void; onLater: () => void; onDone: () => void;
}) {
  const modal = useModal();
  const now = useNow();
  const [silent, setSilent] = useState(false);
  const { tone, title, time } = ring;

  useEffect(() => {
    hushMusic();
    const stop = ringLoud(tone);
    const buzz = () => navigator.vibrate?.([400, 200, 400]);
    buzz();
    const timer = setInterval(() => { buzz(); setSilent(!soundReady()); }, 1500);
    if (document.visibilityState === "hidden") void showDevice(showTitle ? title : "Despertador", showTitle ? `Despertador das ${time}` : "Abra o app para desligar.", "despertador");
    let screen: WakeLockSentinel | undefined;
    let over = false;
    navigator.wakeLock?.request("screen").then((s) => { if (over) s.release(); else screen = s; }).catch(() => {});
    return () => { over = true; stop(); clearInterval(timer); navigator.vibrate?.(0); screen?.release().catch(() => {}); };
  }, [tone, title, time, showTitle]);

  const label = ring.kind === "dormir" ? "Hora de dormir" : ring.kind === "atividade" ? "Está na hora" : "Despertador";
  return (
    <dialog {...modal} aria-label={`${label}: ${title}`} className={`focus-mode ring ring-${ring.kind}`}>
      <div className={page}>
        <div className="text-center">
          <p className="text-accent">{label}{ring.key === "teste" && " (teste)"}</p>
          <p className="ring-clock mt-1 font-display font-bold tabular-nums">{now?.time ?? time}</p>
          <h2 className="mt-1 text-xl font-medium text-balance break-words">{title}</h2>
          {silent && <p role="status" className="mt-2 text-sm text-soft">Toque na tela para ligar o som.</p>}
        </div>
        {ring.math ? <Questions level={ring.level} onDone={onStop} /> : (
          <div className="mt-auto grid gap-3 pt-8">
            {ring.kind === "dormir" && <p className="mb-4 text-center text-soft text-balance">{name ? `${firstName(name)}, o` : "O"} que ficou para trás cabe em amanhã. Agora é descansar.</p>}
            <button type="button" onClick={ring.entry && ring.entry.kind !== "compromisso" ? onDone : onStop} className="btn btn-accent press min-h-16 rounded-2xl text-xl">
              {ring.kind === "dormir" ? "Vou dormir" : ring.entry && ring.entry.kind !== "compromisso" ? "Fiz" : "Desligar"}
            </button>
            <div className="flex gap-3">
              <button type="button" onClick={onLater} className="btn press min-h-13 flex-1 rounded-2xl border border-line">Em {minutes} min</button>
              {ring.entry && ring.entry.kind !== "compromisso" && <button type="button" onClick={onStop} className="btn press min-h-13 flex-1 rounded-2xl border border-line">Só desligar</button>}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "apagar", "0", "ok"];

/** Contas para acordar de vez. Errar troca a conta e não conta ponto. */
function Questions({ level, onDone }: { level: Ring["level"]; onDone: () => void }) {
  const [right, setRight] = useState(0);
  const [current, setCurrent] = useState(() => question(level));
  const [text, setText] = useState("");
  const [wrong, setWrong] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);

  function press(key: string) {
    if (key === "apagar") return setText((t) => t.slice(0, -1));
    if (key !== "ok") { setWrong(false); return setText((t) => (t + key).slice(0, 4)); }
    if (!text) return;
    const ok = Number(text) === current.answer;
    if (ok && right + 1 === QUESTIONS) return onDone();
    navigator.vibrate?.(12);
    setRight(ok ? right + 1 : right);
    setWrong(!ok);
    setText("");
    let next = question(level);
    while (next.text === current.text) next = question(level);
    setCurrent(next);
  }
  function onKeyDown(event: KeyboardEvent) {
    const key = event.key === "Enter" ? "ok" : event.key === "Backspace" ? "apagar" : event.key;
    if (!KEYS.includes(key)) return;
    event.preventDefault();
    press(key);
  }

  return (
    <div ref={box} tabIndex={-1} onKeyDown={onKeyDown} className="mt-auto pt-5 outline-none">
      <div className="flex gap-1.5" role="img" aria-label={`${right} de ${QUESTIONS} contas certas`}>
        {Array.from({ length: QUESTIONS }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < right ? "bg-accent" : "bg-raised"}`} />)}
      </div>
      <p role="status" className={`mt-3 text-center text-sm ${wrong ? "text-danger" : "text-soft"}`}>
        {wrong ? "Não foi dessa vez. Tente esta outra." : `Conta ${right + 1} de ${QUESTIONS}. O som para na última.`}
      </p>
      <p className="mt-1 text-center font-display text-4xl font-semibold whitespace-nowrap tabular-nums" aria-live="polite">
        {current.text} = <span className={text ? "text-accent" : "text-soft"}>{text || "?"}</span>
      </p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {KEYS.map((key) => (
          <button key={key} type="button" onClick={() => press(key)}
            className={`press min-h-14 rounded-2xl ${key === "ok" ? "bg-accent text-lg font-semibold text-ground" : key === "apagar" ? "text-soft" : "bg-surface font-display text-2xl tabular-nums"}`}>
            {key === "ok" ? "OK" : key === "apagar" ? "Apagar" : key}
          </button>
        ))}
      </div>
    </div>
  );
}

function Awake({ name, onClose }: { name: string; onClose: () => void }) {
  const modal = useModal();
  const now = useNow();
  function start() {
    onClose();
    // Com o app bloqueado, a palavra do dia espera o desbloqueio.
    if (!lockIsOn()) window.dispatchEvent(new Event("palavra-do-dia"));
  }
  return (
    <dialog {...modal} aria-label="Você acordou" className="focus-mode ring ring-acordar">
      <div className={page}>
        <div className="my-auto text-center">
          <p className="text-soft">{(now ?? nowLocal()).time}</p>
          <h2 className="mt-2 font-display text-4xl font-semibold text-balance">{greeting(now?.time ?? "06:00")}{name && `, ${firstName(name)}`}.</h2>
          <p className="mt-3 text-soft text-balance">Cabeça ligada. Levante, beba um copo de água e comece devagar.</p>
        </div>
        <button type="button" onClick={start} className="btn btn-accent press min-h-14 rounded-2xl text-lg">Começar o dia</button>
      </div>
    </dialog>
  );
}
