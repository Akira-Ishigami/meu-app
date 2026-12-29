"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, formatRelative, nowLocal } from "@/lib/dates";
import { testPush } from "@/lib/actions/push";
import { enablePush, renewPush } from "@/lib/push-client";
import { notifyPermission, showDevice } from "@/lib/notify";
import { ALARM_START, alarmRings, LEVELS, momentOf, nextRing, sleepLength, type Alarm, type AlarmKind, type Ring } from "@/lib/ring";
import { WEEKDAYS } from "@/lib/recurrence";
import { playOnce, TONES, unlockSound, type ToneName } from "@/lib/sound";
import { hhmm } from "@/lib/dates";
import { useNow } from "./rest-screen";
import { testRing } from "./ringer";
import { Field } from "./ui";

export function ToneField({ value, label = "Som" }: { value: ToneName; label?: string }) {
  const [tone, setTone] = useState(value);
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <Field label={label}>
          <select name="tone" value={tone} onChange={(e) => setTone(e.target.value as ToneName)}>
            {Object.entries(TONES).map(([key, t]) => <option key={key} value={key}>{t.label}</option>)}
          </select>
        </Field>
      </div>
      <button type="button" className="btn border border-line" onClick={() => { unlockSound(); setTimeout(() => playOnce(tone), 60); }}>Ouvir</button>
    </div>
  );
}

export function AlarmFields({ alarm, kind: first = "geral" }: { alarm?: Alarm; kind?: AlarmKind }) {
  const kind = alarm?.kind ?? first;
  const start = ALARM_START[kind];
  const [math, setMath] = useState(alarm?.math ?? start.math);
  const name = <Field label="Nome"><input name="title" required maxLength={200} placeholder="Remédio, buscar alguém" defaultValue={alarm?.title ?? start.title} /></Field>;
  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      {kind === "geral" ? name : <input type="hidden" name="title" value={alarm?.title ?? start.title} />}
      <Field label="Horário"><input type="time" name="time" required defaultValue={alarm ? hhmm(alarm.time) : start.time} className="font-display text-3xl!" /></Field>
      <fieldset>
        <legend className="mb-1.5 text-sm text-soft">Dias (nenhum marcado: toca uma vez só)</legend>
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((day, i) => (
            <label key={day} className="grid min-h-11 cursor-pointer place-items-center rounded-lg border border-line text-sm text-soft has-checked:border-accent has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-accent">
              <input type="checkbox" name="weekdays" value={i} defaultChecked={(alarm?.weekdays ?? start.weekdays).includes(i)} className="sr-only" />{day}
            </label>
          ))}
        </div>
      </fieldset>
      <details>
        <summary className="flex min-h-11 items-center text-soft">Som e contas para desligar</summary>
        <div className="mt-2 grid gap-4">
          <ToneField value={alarm?.tone ?? start.tone} />
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="math" checked={math} onChange={(e) => setMath(e.target.checked)} className="size-5 shrink-0 accent-accent" />
            Só desliga depois de 4 contas
          </label>
          {math && (
            <Field label="Contas">
              <select name="level" defaultValue={alarm?.level ?? "media"}>{Object.entries(LEVELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
            </Field>
          )}
        </div>
      </details>
    </>
  );
}

export function SleepFields({ bed, wake, quiet }: { bed: string; wake: string; quiet: boolean }) {
  const [[from, to], setTimes] = useState([bed, wake]);
  return (
    <>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Dormir às"><input type="time" name="dormir" required value={from} onChange={(e) => setTimes([e.target.value, to])} className="font-display text-2xl!" /></Field>
        <Field label="Acordar às"><input type="time" name="acordar" required value={to} onChange={(e) => setTimes([from, e.target.value])} className="font-display text-2xl!" /></Field>
      </div>
      {from && to && <p aria-live="polite">{sleepLength(from, to)} de sono</p>}
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" name="quiet" defaultChecked={quiet} className="size-5 shrink-0 accent-accent" />Sem lembretes enquanto durmo
      </label>
      <p className="-mt-2 text-sm text-soft">Os despertadores continuam tocando. Para mudar os dias, toque em cada um deles na lista.</p>
    </>
  );
}

export const TestAlarm = ({ ring }: { ring: Ring }) => (
  <button type="button" className="btn btn-quiet px-3 text-sm" onClick={() => { unlockSound(); testRing(ring); }}>Testar</button>
);

/** Deixa a tela acesa e escura à noite: é o que permite o app tocar de manhã. */
export function NightMode({ alarms, entries }: { alarms: Alarm[]; entries: Ring[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn min-h-12 w-full border border-line" onClick={() => { unlockSound(); setOpen(true); }}>Modo cabeceira</button>
      {open && <Night alarms={alarms} entries={entries} onClose={() => setOpen(false)} />}
    </>
  );
}

function Night({ alarms, entries, onClose }: { alarms: Alarm[]; entries: Ring[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const now = useNow();
  const [awake, setAwake] = useState(true);

  useEffect(() => {
    dialog.current?.showModal();
    let screen: WakeLockSentinel | undefined;
    let over = false;
    // O aparelho solta a tela quando o app sai da frente: pede de novo ao voltar.
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (over) return void lock.release();
        screen = lock;
        setAwake(true);
      } catch { setAwake(false); }
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => { over = true; document.removeEventListener("visibilitychange", hold); screen?.release().catch(() => {}); };
  }, []);

  const { date, time } = now ?? nowLocal();
  const next = nextRing([...alarmRings(alarms, Array.from({ length: 8 }, (_, i) => addDays(date, i))), ...entries], momentOf(date, time));
  return (
    <dialog ref={dialog} aria-label="Modo cabeceira" className="focus-mode night" onClose={onClose}>
      <div className="flex min-h-dvh flex-col items-center px-6 pt-[calc(2rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center">
        <div className="rest-drift my-auto">
          <p className="ring-clock font-display font-semibold tabular-nums">{time}</p>
          <p className="mt-3 text-lg text-balance">{next ? `${next.title}, ${formatRelative(next.date, date).toLowerCase()} às ${next.time}` : "Nenhum despertador ligado"}</p>
        </div>
        <p className="mb-4 max-w-xs text-sm text-balance">{awake ? "Deixe no carregador, com o volume alto e esta tela aberta." : "Este aparelho não deixou manter a tela acesa. Use também o despertador do celular."}</p>
        <button type="button" className="btn min-h-12 border border-current px-8" onClick={() => dialog.current?.close()}>Sair</button>
      </div>
    </dialog>
  );
}

const STATUS = {
  sem: "Este navegador não tem notificações. No iPhone, elas só existem no app instalado na Tela de Início.",
  default: "Ainda não liberadas neste aparelho.",
  granted: "Liberadas neste aparelho.",
  denied: "Bloqueadas neste aparelho. Libere nos ajustes do celular ou do navegador.",
};

export function DeviceNotifications({ tone }: { tone: ToneName }) {
  const [status, setStatus] = useState<keyof typeof STATUS>();
  const [message, setMessage] = useState("");
  const [closed, setClosed] = useState<boolean>();
  // eslint-disable-next-line react-hooks/set-state-in-effect -- só o navegador sabe a permissão
  useEffect(() => setStatus(notifyPermission()), []);
  useEffect(() => { if (status === "granted") void enablePush().then(setClosed); }, [status]);
  async function test() {
    playOnce(tone);
    // Com o envio ligado, o teste passa pelo mesmo caminho dos avisos de verdade.
    const result = closed ? await testPush().catch(() => ({ error: "Sem resposta do servidor." })) : null;
    if (result) return setMessage(result.error ?? "Feche o app agora. O aviso chega em até 1 minuto.");
    setMessage((await showDevice("Meu Dia", "É assim que o aviso chega.", "teste")) ? "Enviada. Se não apareceu, veja se o aparelho está no modo Não perturbe." : "Não foi possível mostrar.");
  }
  return (
    <div className="grid justify-items-start gap-3">
      <p className="text-soft">{status ? STATUS[status] : "Verificando..."}</p>
      {closed !== undefined && <p>{closed ? "Este aparelho recebe os avisos mesmo com o app fechado." : "Com o app fechado, os avisos ainda não chegam neste aparelho. Abra esta tela com internet para tentar de novo."}</p>}
      {status === "default" && <button type="button" className="btn btn-primary" onClick={async () => setStatus(await Notification.requestPermission())}>Liberar notificações</button>}
      {status === "granted" && <button type="button" className="btn border border-line" onClick={test}>Enviar um teste</button>}
      {message && <p role="status" className="text-sm text-soft">{message}</p>}
      {status === "granted" && (
        <details className="w-full">
          <summary className="min-h-11 py-2.5">Não chegou no iPhone?</summary>
          <ol className="grid list-decimal gap-2 pb-3 pl-5 text-soft">
            <li>Em Ajustes, Notificações, Meu Dia: ligue Permitir Notificações, Tela Bloqueada, Banners e Sons.</li>
            <li>Na mesma tela, se houver a opção de entrega, escolha Imediata, e não o resumo programado.</li>
            <li>Em Ajustes, Foco: com Não Perturbe, Dormir ou Trabalho ligado, o aviso fica escondido. Desligue ou adicione o Meu Dia aos apps permitidos.</li>
          </ol>
          <button type="button" className="btn border border-line" onClick={async () => {
            setMessage("Ligando de novo...");
            const ok = await renewPush();
            setClosed(ok);
            setMessage(ok ? "Ligado de novo. Agora envie um teste." : "Não deu para ligar. Confira a internet e tente de novo.");
          }}>Ligar de novo neste aparelho</button>
        </details>
      )}
    </div>
  );
}
