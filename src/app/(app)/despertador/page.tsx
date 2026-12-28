import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton, Switch } from "@/components/actions";
import { AlarmFields, NightMode, TestAlarm } from "@/components/alarm-controls";
import { FormSheet } from "@/components/form-sheet";
import { List, PageHeader, Section } from "@/components/ui";
import { loadAgenda, type Entry } from "@/lib/agenda";
import { addDays, formatRelative, hhmm, nowLocal } from "@/lib/dates";
import { act } from "@/lib/offline/act";
import { loadNotify } from "@/lib/notify";
import { alarmRings, describeDays, entryRings, isOn, loadAlarms, momentOf, nextRing, ringOf, type AlarmKind } from "@/lib/ring";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Despertador" };

const TABLE = { tarefa: "tasks", lembrete: "reminders", compromisso: "events" } as const;
const NAME = { tarefa: "Tarefa", lembrete: "Lembrete", compromisso: "Agenda" } as const;
type Kind = keyof typeof TABLE;

export default async function AlarmPage() {
  const supabase = await requireUser();
  const now = nowLocal();
  const dates = Array.from({ length: 8 }, (_, i) => addDays(now.date, i));
  const [alarms, agenda, settings] = await Promise.all([loadAlarms(supabase), loadAgenda(supabase, now.date, dates[7]), loadNotify(supabase)]);
  const clock = momentOf(now.date, now.time);
  const entries = entryRings(agenda, settings.tone);
  const next = nextRing([...alarmRings(alarms, dates), ...entries], clock);

  // Cada atividade aparece uma vez, na próxima data em que acontece.
  const seen = new Set<string>();
  const activities = agenda.filter((e): e is Entry & { kind: Kind; time: string } => {
    if (!(e.kind in TABLE) || !e.time || e.done || momentOf(e.date, e.time) <= clock || seen.has(e.kind + e.id)) return false;
    seen.add(e.kind + e.id);
    return true;
  });
  const create = (kind: AlarmKind, label: string, className?: string) => (
    <FormSheet title="Novo despertador" trigger={label} triggerClassName={className} action={act("saveAlarm", null)}><AlarmFields kind={kind} /></FormSheet>
  );

  return (
    <>
      <PageHeader title="Despertador">{create("geral", "Novo")}</PageHeader>

      <div className="rounded-2xl bg-surface p-4">
        <p className="text-sm text-soft">Próximo a tocar</p>
        {next ? (
          <>
            <p className="font-display text-5xl leading-tight font-semibold text-accent tabular-nums">{next.time}</p>
            <p className="mb-4 break-words">{next.title}, {formatRelative(next.date, now.date).toLowerCase()}</p>
          </>
        ) : <p className="mt-1 mb-4 text-lg">Nenhum ligado</p>}
        <NightMode alarms={alarms} entries={entries} />
        <p className="mt-3 text-sm text-soft">O app só toca aberto. À noite, use o modo cabeceira com o celular no carregador e deixe também o alarme do iPhone como reserva.</p>
      </div>

      <Section title="Seus despertadores">
        {alarms.length > 0 && (
          <List>
            {alarms.map((a) => {
              const on = isOn(a, clock);
              return (
                <li key={a.id} className="py-3">
                  <div className="flex items-center gap-4">
                    <FormSheet title="Editar despertador" action={act("saveAlarm", a.id)} triggerClassName="min-w-0 flex-1 text-left" trigger={
                      <>
                        <span className={`block font-display text-4xl leading-tight font-semibold tabular-nums ${on ? "" : "text-soft"}`}>{hhmm(a.time)}</span>
                        <span className={`block break-words ${on ? "" : "text-soft"}`}>{a.title}</span>
                        <span className="block text-sm text-soft">{describeDays(a, now.date)}{a.math && ", 4 contas para desligar"}</span>
                      </>
                    }><AlarmFields alarm={a} /></FormSheet>
                    <Switch checked={on} label={`Ligar ${a.title}, ${hhmm(a.time)}`} action={act("setAlarmActive", a.id)} />
                  </div>
                  <div className="-ml-3 flex flex-wrap">
                    <TestAlarm ring={ringOf(a, now.date)} />
                    <ActionButton action={act("archiveItem", "alarms", a.id, true)}>Arquivar</ActionButton>
                  </div>
                </li>
              );
            })}
          </List>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          {!alarms.some((a) => a.kind === "acordar") && create("acordar", "Hora de acordar", "btn border border-line px-2")}
          {!alarms.some((a) => a.kind === "dormir") && create("dormir", "Hora de dormir", "btn border border-line px-2")}
        </div>
      </Section>

      <Section title="Atividades que tocam">
        <p className="mt-1 mb-3 text-sm text-soft">Ligue para a atividade tocar em tela cheia na hora marcada. Aparece aqui o que tem horário nos próximos 7 dias.</p>
        {activities.length ? (
          <List>
            {activities.map((e) => (
              <li key={e.kind + e.id} className="flex items-center gap-4 py-2.5">
                <span className="w-14 shrink-0 font-display text-lg tabular-nums">{e.time}</span>
                <span className="min-w-0 flex-1"><span className="block break-words">{e.title}</span><span className="block text-sm text-soft">{NAME[e.kind]}, {formatRelative(e.date, now.date).toLowerCase()}</span></span>
                <Switch checked={Boolean(e.rings)} label={`Tocar: ${e.title}, ${e.time}`} action={act("setRings", TABLE[e.kind], e.id)} />
              </li>
            ))}
          </List>
        ) : <p className="border-y border-line py-6 text-soft">Nenhuma tarefa, lembrete ou compromisso com horário.</p>}
      </Section>
      <Link href="/notificacoes" className="mt-4 inline-flex min-h-10 items-center text-sm text-soft hover:text-ink">Personalizar notificações</Link>
    </>
  );
}
