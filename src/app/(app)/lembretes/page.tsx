import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/actions";
import { EditMark, FormSheet } from "@/components/form-sheet";
import { ReadingCard } from "@/components/reading-card";
import { ReminderFields } from "@/components/reminder-fields";
import { Empty, Field, List, PageHeader, Section } from "@/components/ui";
import { PLANS } from "@/lib/bible";
import { formatRelative, nowLocal } from "@/lib/dates";
import { getReading } from "@/lib/queries";
import { ROUTINE } from "@/lib/routine";
import { describeRule, nextOccurrence } from "@/lib/recurrence";
import { requireUser, unwrap } from "@/lib/supabase/server";
import type { ReadingPlan, Reminder } from "@/lib/types";
import { act } from "@/lib/offline/act";
import { normalizeSearch } from "@/lib/text";
import { isWater, WATER } from "@/lib/water";

export const metadata: Metadata = { title: "Lembretes" };

export default async function RemindersPage({ searchParams }: PageProps<"/lembretes">) {
  const archived = (await searchParams).arquivados === "1";
  const supabase = await requireUser();
  const now = nowLocal();
  const base = supabase.from("reminders").select("*").order("time").limit(300);
  const [reminderResult, planResult, reading] = await Promise.all([
    (archived ? base.not("archived_at", "is", null) : base.is("archived_at", null)).returns<Reminder[]>(),
    archived
      ? supabase.from("reading_plans").select("id, name, start_date, archived_at").not("archived_at", "is", null).returns<ReadingPlan[]>()
      : { data: [] as ReadingPlan[], error: null },
    getReading(now.date),
  ]);
  const plan = reading?.plan ?? null;
  const archivedPlans = unwrap(planResult) ?? [];
  const reminders = (unwrap(reminderResult) ?? [])
    .map((r) => ({ r, next: r.active ? nextOccurrence(r, now) : null }))
    .sort((a, b) => (a.next ?? "9999").localeCompare(b.next ?? "9999"));

  const known = new Set(reminders.map(({ r }) => normalizeSearch(r.title)));
  const ready = [WATER, ...ROUTINE.filter((r) => !r.reading).map((r) => r.title)].every((title) => known.has(normalizeSearch(title)));
  // Os copos do dia têm tela própria e apareceriam aqui em oito linhas iguais.
  const cups = archived ? [] : reminders.filter(({ r }) => isWater(r.title));
  const shown = reminders.filter((x) => !cups.includes(x));

  return (
    <>
      <PageHeader title={archived ? "Lembretes arquivados" : "Lembretes"}>
        {!archived && (
          <FormSheet title="Novo lembrete" trigger="Novo" action={act("saveReminder", null)}>
            <ReminderFields plan={plan} today={now.date} />
          </FormSheet>
        )}
      </PageHeader>
      {!archived && !ready && (
        <div className="mb-5 grid justify-items-start gap-3 rounded-2xl bg-surface p-4">
          <p>Água, café da manhã, almoço e jantar já têm horários prontos.</p>
          <ActionButton action={act("startRoutine")} className="btn btn-primary">Ligar tudo</ActionButton>
          <FormSheet title="Montar rotina do dia" trigger="Montar rotina" triggerClassName="btn btn-quiet -ml-4" action={act("saveRoutine")}>
            <ul className="grid gap-1">
              {ROUTINE.map((r, i) => (
                <li key={i} className="flex items-center justify-between gap-3">
                  <label className="flex min-h-11 flex-1 items-center gap-3">
                    <input type="checkbox" name={`on-${i}`} defaultChecked className="size-5 accent-accent" />{r.title}
                  </label>
                  <span className="w-32"><input type="time" name={`time-${i}`} defaultValue={r.time} aria-label={`Horário: ${r.title}`} /></span>
                </li>
              ))}
            </ul>
            {!plan && (
              <>
                <Field label="Plano de leitura bíblica">
                  <select name="plan">{Object.entries(PLANS).map(([key, p]) => <option key={key} value={key}>{p.name}</option>)}</select>
                </Field>
                <input type="hidden" name="start_date" value={now.date} />
              </>
            )}
          </FormSheet>
          <p className="text-sm text-soft">Para ser avisado com o app fechado, libere em <Link href="/notificacoes" className="underline underline-offset-4">Notificações</Link>.</p>
        </div>
      )}

      {reminders.length ? (
        <List>
          {cups.length > 0 && (
            <li><Link href="/agua" className="flex min-h-15 items-center justify-between gap-3 py-3"><span><span className="block">Beber água</span><span className="block text-sm text-soft">{cups.length} {cups.length === 1 ? "copo" : "copos"} por dia</span></span><span className="text-sm text-accent underline underline-offset-4">Ver</span></Link></li>
          )}
          {shown.map(({ r, next }) => (
            <li key={r.id} className="flex items-center gap-2 py-3">
              <FormSheet
                title="Editar lembrete"
                action={act("saveReminder", r.id)}
                triggerClassName="min-w-0 flex-1 text-left"
                remove={archived ? undefined : { action: act("archiveReminder", r.id, true), confirm: "Arquivar este lembrete em todas as datas?" }}
                trigger={
                  <>
                    <span className={`block break-words ${r.active ? "" : "text-soft"}`}>{r.title}<EditMark /></span>
                    <span className="block text-sm text-soft">
                      {describeRule(r, now.date)}
                      {!r.active ? " (pausado)" : !next ? " (encerrado)" : r.frequency !== "unica" ? `. Próximo: ${formatRelative(next, now.date)}` : ""}
                    </span>
                  </>
                }
              >
                <ReminderFields reminder={r} plan={plan} today={now.date} />
              </FormSheet>
              {archived ? <ActionButton action={act("archiveReminder", r.id, false)}>Restaurar</ActionButton>
                : <ActionButton action={act("setReminderActive", r.id, !r.active)}>{r.active ? "Pausar" : "Retomar"}</ActionButton>}
            </li>
          ))}
        </List>
      ) : (
        <Empty>{archived ? "Nenhum lembrete arquivado." : "Nenhum lembrete ainda."}</Empty>
      )}
      <Link className="mt-2 inline-flex min-h-10 items-center text-sm text-soft hover:text-ink" href={archived ? "/lembretes" : "/lembretes?arquivados=1"}>
        {archived ? "Voltar aos lembretes" : "Ver arquivados"}
      </Link>

      {archived ? (
        archivedPlans.length > 0 && (
          <Section title="Planos de leitura arquivados">
            <List>
              {archivedPlans.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                  <span>{p.name}, início {formatRelative(p.start_date, now.date)}</span>
                  <span className="flex flex-wrap justify-end"><ActionButton action={act("archivePlan", p.id, false)}>Restaurar</ActionButton></span>
                </li>
              ))}
            </List>
          </Section>
        )
      ) : (
        <Section title="Leitura bíblica">
          <div className="mt-2">
            {reading ? (
              <>
                <ReadingCard reading={reading} />
                <ActionButton confirm="Arquivar este plano? Seu progresso fica guardado e você pode restaurar depois." action={act("archivePlan", reading.plan.id, true)}>
                  Arquivar plano
                </ActionButton>
              </>
            ) : (
              <div className="grid justify-items-start gap-4 rounded-xl bg-surface p-4">
                <p className="text-soft">Escolha um plano e marque cada dia conforme ler.</p>
                <FormSheet title="Novo plano de leitura" trigger="Criar plano" action={act("createPlan")}>
                  <Field label="Plano">
                    <select name="plan">
                      {Object.entries(PLANS).map(([key, p]) => <option key={key} value={key}>{p.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Começa em"><input type="date" name="start_date" required defaultValue={now.date} /></Field>
                </FormSheet>
              </div>
            )}
          </div>
        </Section>
      )}
    </>
  );
}
