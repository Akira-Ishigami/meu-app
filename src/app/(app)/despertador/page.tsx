import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton, Switch } from "@/components/actions";
import { AlarmFields, NightMode, SleepFields, TestAlarm } from "@/components/alarm-controls";
import { EditMark, FormSheet } from "@/components/form-sheet";
import { List, PageHeader } from "@/components/ui";
import { loadAgenda, type Entry } from "@/lib/agenda";
import { addDays, formatRelative, hhmm, nowLocal } from "@/lib/dates";
import { loadNotify } from "@/lib/notify";
import { act } from "@/lib/offline/act";
import { ALARM_START, alarmRings, describeDays, entryRings, isOn, loadAlarms, momentOf, nextRing, ringOf, sleepLength, type Alarm } from "@/lib/ring";
import { requireUser } from "@/lib/supabase/server";
import { isWater } from "@/lib/water";

export const metadata: Metadata = { title: "Despertador" };

const TABLE = { tarefa: "tasks", lembrete: "reminders", compromisso: "events" } as const;
type Kind = keyof typeof TABLE;

export default async function AlarmPage() {
  const supabase = await requireUser();
  const now = nowLocal();
  const dates = Array.from({ length: 8 }, (_, i) => addDays(now.date, i));
  const [alarms, agenda, settings] = await Promise.all([loadAlarms(supabase), loadAgenda(supabase, now.date, dates[7]), loadNotify(supabase)]);
  const clock = momentOf(now.date, now.time);
  const entries = entryRings(agenda, settings.tone);
  const next = nextRing([...alarmRings(alarms, dates), ...entries], clock);

  // Cada atividade aparece uma vez, na próxima data em que acontece. A água já avisa sozinha.
  const seen = new Set<string>();
  const activities = agenda.filter((e): e is Entry & { kind: Kind; time: string } => {
    if (!(e.kind in TABLE) || !e.time || e.done || isWater(e.title) || momentOf(e.date, e.time) <= clock || seen.has(e.kind + e.id)) return false;
    seen.add(e.kind + e.id);
    return true;
  });

  // Os dois horários do sono, mesmo antes de existirem.
  const [bed, wake] = (["dormir", "acordar"] as const).map((kind) => {
    const alarm = alarms.find((a) => a.kind === kind);
    return { time: hhmm(alarm?.time ?? ALARM_START[kind].time), on: Boolean(alarm && isOn(alarm, clock)) };
  });

  const face = (time: string, title: string, days: string, on: boolean) => (
    <>
      <span className={`block font-display text-4xl leading-tight font-semibold tabular-nums ${on ? "" : "text-soft"}`}>{time}</span>
      <span className="block break-words text-soft">{title}, {days.toLowerCase()}<EditMark /></span>
    </>
  );
  // Acordar e dormir aparecem sempre, mesmo antes de existirem.
  const row = (a: Alarm) => (
    <li key={a.id} className="py-3">
      <div className="flex items-center gap-4">
        <FormSheet title="Mudar despertador" action={act("saveAlarm", a.id)} triggerClassName="min-w-0 flex-1 text-left" trigger={face(hhmm(a.time), a.title, describeDays(a, now.date), isOn(a, clock))}>
          <AlarmFields alarm={a} />
          <div className="-ml-3 flex"><TestAlarm ring={ringOf(a, now.date)} /><ActionButton confirm="Apagar este despertador?" action={act("archiveItem", "alarms", a.id, true)}>Apagar</ActionButton></div>
        </FormSheet>
        <Switch checked={isOn(a, clock)} label={`Ligar ${a.title}, ${hhmm(a.time)}`} action={act("setAlarmActive", a.id)} />
      </div>
    </li>
  );
  const preset = (kind: "acordar" | "dormir") => {
    const existing = alarms.filter((a) => a.kind === kind);
    if (existing.length) return existing.map(row);
    const { title, time, weekdays } = ALARM_START[kind];
    return (
      <li key={kind} className="flex items-center gap-4 py-3">
        <FormSheet title="Mudar despertador" action={act("saveAlarm", null)} triggerClassName="min-w-0 flex-1 text-left" trigger={face(time, title, describeDays({ weekdays, once_on: null }, now.date), false)}><AlarmFields kind={kind} /></FormSheet>
        <Switch checked={false} label={`Ligar ${title}, ${time}`} action={act("startAlarm", kind)} />
      </li>
    );
  };

  return (
    <>
      <PageHeader title="Despertador">
        <FormSheet title="Novo despertador" trigger="Novo" action={act("saveAlarm", null)}><AlarmFields /></FormSheet>
      </PageHeader>
      <p className="mb-4 text-soft">{next ? `Próximo: ${next.title}, ${formatRelative(next.date, now.date).toLowerCase()} às ${next.time}` : "Nenhum ligado. Ligue no botão ou toque na hora para mudar."}</p>
      <section aria-labelledby="sono" className="mb-4 flex items-center gap-4 rounded-2xl bg-surface p-4">
        <div className="min-w-0 flex-1">
          <h2 id="sono" className="font-medium">Meu sono</h2>
          <p className="text-soft">{bed.on ? `Das ${bed.time} às ${wake.time}, ${sleepLength(bed.time, wake.time)}` : "Escolha a hora de dormir"}</p>
        </div>
        <FormSheet title="Meu sono" trigger={bed.on ? "Mudar" : "Definir"} triggerClassName="btn border border-line" action={act("saveSleep")}>
          <SleepFields bed={bed.time} wake={wake.time} quiet={Boolean(settings.quiet_from)} />
        </FormSheet>
      </section>
      <List>
        {preset("acordar")}
        {preset("dormir")}
        {alarms.filter((a) => a.kind === "geral").map(row)}
      </List>

      {alarms.some((a) => isOn(a, clock)) && (
        <section aria-labelledby="relogio" className="mt-6 rounded-2xl bg-surface p-4">
          <h2 id="relogio" className="font-medium">Tocar com o app fechado</h2>
          <p className="mt-1 text-sm text-soft">O iPhone não deixa um site tocar fechado. Quem toca é o Relógio: toque no horário para criar o alarme lá.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {alarms.filter((a) => isOn(a, clock)).map((a) => (
              <a key={a.id} href={`shortcuts://run-shortcut?name=Alarme%20Meu%20Dia&input=text&text=${hhmm(a.time)}`} className="btn press border border-line">{a.title}, {hhmm(a.time)}</a>
            ))}
          </div>
          <details className="mt-2 text-sm text-soft">
            <summary className="flex min-h-11 items-center">Preparar uma vez só</summary>
            <ol className="grid list-decimal gap-1 pl-5">
              <li>Abra o app Atalhos e toque em +.</li>
              <li>Dê o nome Alarme Meu Dia, escrito assim.</li>
              <li>Adicione a ação Criar Alarme.</li>
              <li>Na hora do alarme, escolha Entrada do Atalho e salve.</li>
              <li>Para repetir nos outros dias, ligue Repetir no alarme, no Relógio.</li>
            </ol>
          </details>
        </section>
      )}

      <div className="mt-6 rounded-2xl bg-surface p-4">
        <NightMode alarms={alarms} entries={entries} />
        <p className="mt-3 text-sm text-soft">Com o app fechado, chega só um aviso, que não toca no modo silencioso. O despertador inteiro, com som e contas, precisa do app aberto.</p>
      </div>

      {activities.length > 0 && (
        <details className="mt-4 rounded-2xl bg-surface px-4">
          <summary className="flex min-h-14 items-center">Tocar também nas atividades</summary>
          <ul className="divide-y divide-line border-t border-line">
            {activities.map((e) => (
              <li key={e.kind + e.id} className="flex items-center gap-4 py-2.5">
                <span className="w-14 shrink-0 font-display text-lg tabular-nums">{e.time}</span>
                <span className="min-w-0 flex-1"><span className="block break-words">{e.title}</span><span className="block text-sm text-soft">{formatRelative(e.date, now.date)}</span></span>
                <Switch checked={Boolean(e.rings)} label={`Tocar: ${e.title}, ${e.time}`} action={act("setRings", TABLE[e.kind], e.id)} />
              </li>
            ))}
          </ul>
        </details>
      )}
      <Link href="/notificacoes" className="mt-4 inline-flex min-h-11 items-center text-sm text-soft hover:text-ink">Notificações</Link>
    </>
  );
}
