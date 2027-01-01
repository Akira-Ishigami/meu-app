import { Celebrate } from "@/components/celebrate";
import Link from "next/link";
import { DailyWordButton } from "@/components/daily-word";
import { EntryRow, toggleAction } from "@/components/entry-row";
import { FocusDeck, type DeckItem } from "@/components/focus-deck";
import { NewsBell } from "@/components/news-bell";
import { NotifyPrompt } from "@/components/notify-prompt";
import { QuickCapture } from "@/components/quick-capture";
import { RepeatCard } from "@/components/repeat-card";
import { isOverdue, NewTask, TaskItem } from "@/components/task-item";
import { Empty, List } from "@/components/ui";
import { forgotNote, loadAgenda, type Entry } from "@/lib/agenda";
import { isAsked } from "@/lib/answers";
import { addDays, formatMonthName, formatRelative, formatWeekday, hhmm, nowLocal } from "@/lib/dates";
import { loadEmails, urgentEmail } from "@/lib/emails";
import { insights } from "@/lib/finance";
import { loadFinance } from "@/lib/finance-data";
import { formatMoney } from "@/lib/money";
import { alarmItems, dueItems } from "@/lib/alarm";
import { CheerLine } from "@/components/cheer-line";
import { dayMood, greeting } from "@/lib/cheer";
import { loadName } from "@/lib/profile";
import { loadNotify } from "@/lib/notify";
import { alarmRings, entryRings, loadAlarms, momentOf, nextRing } from "@/lib/ring";
import { Icon } from "@/components/nav";
import { ICONS } from "@/lib/areas";
import { byDue, getReading } from "@/lib/queries";
import { withReading } from "@/lib/reading";
import { EyeButton, Secret, SecretText } from "@/components/year-income";
import { ShrinkHeader } from "@/components/shrink-header";
import { requireUser, unwrap } from "@/lib/supabase/server";
import type { Task } from "@/lib/types";
import { act } from "@/lib/offline/act";
import { isWater } from "@/lib/water";

const more = "inline-flex min-h-10 items-center text-sm text-soft hover:text-ink";
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div className="relative grid size-18 shrink-0 place-items-center" role="img" aria-label={`${done} de ${total} feitos hoje`}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="3.5" aria-hidden>
        <circle cx="20" cy="20" r="17" className="stroke-raised" />
        {done > 0 && <circle cx="20" cy="20" r="17" pathLength={100} strokeLinecap="round" strokeDasharray={`${(done / total) * 100} 100`} className="ring-fill stroke-accent" />}
      </svg>
      <span className="font-display text-lg font-semibold tabular-nums">{done}/{total}</span>
    </div>
  );
}

export default async function TodayPage() {
  const supabase = await requireUser();
  const now = nowLocal();
  const [agenda, taskResult, finishedResult, reading, finance, name, alarms, notify, emails] = await Promise.all([
    loadAgenda(supabase, now.date, addDays(now.date, 7)),
    supabase.from("tasks").select("*").is("archived_at", null).neq("status", "concluida").returns<Task[]>(),
    // Tarefas de outras datas concluídas hoje também contam no progresso.
    supabase.from("tasks").select("id").is("archived_at", null).eq("status", "concluida")
      .gte("completed_at", `${now.date}T00:00:00-04:00`).or(`due_date.is.null,due_date.neq.${now.date}`),
    getReading(now.date),
    loadFinance(supabase, now.date, now.date),
    loadName(supabase),
    loadAlarms(supabase),
    loadNotify(supabase),
    loadEmails(supabase),
  ]);
  const ring = nextRing([...alarmRings(alarms, Array.from({ length: 8 }, (_, i) => addDays(now.date, i))), ...entryRings(agenda, notify.tone)], momentOf(now.date, now.time));
  const mail = urgentEmail(emails, now.date);
  const week = withReading(agenda, reading, now.date);
  const open = (unwrap(taskResult) ?? []).sort(byDue);
  const extraDone = unwrap(finishedResult)?.length ?? 0;

  // Tarefa sem horário aparece como tarefa, com prazo e prioridade; o resto segue a ordem do relógio.
  const today = week.filter((e) => e.date === now.date);
  const schedule = today.filter((e) => e.time || e.kind !== "tarefa");
  const next = schedule.find((e) => e.time && !e.done && !e.missed && e.time >= now.time);
  const tasks = open.filter((t) => t.due_date && (t.due_date < now.date || (t.due_date === now.date && !t.due_time)));
  const others = open.length - tasks.length - schedule.filter((e) => e.kind === "tarefa" && !e.done).length;

  // Três ou mais do mesmo no dia (beber água) viram um cartão só.
  const titles = schedule.filter((e) => e.kind === "lembrete" && e.time).map((e) => e.title);
  const repeated = [...new Set(titles)].filter((t) => titles.filter((other) => other === t).length >= 3);
  const isRepeated = (e: Entry) => e.kind === "lembrete" && repeated.includes(e.title);

  const doable = today.filter((e) => e.done !== null);
  const doneCount = doable.filter((e) => e.done).length + extraDone;
  const total = doable.length + extraDone + tasks.filter((t) => t.due_date! < now.date).length;

  // O lembrete entra no cartão meia hora antes e fica até ser marcado. Do que se repete (beber água), só o mais recente.
  const clock = minutes(now.time);
  const waiting = new Set(dueItems(alarmItems(schedule, now.date), now.time).map((i) => i.id));
  const isNow = (e: Entry) => e.kind !== "lembrete" || !e.time || waiting.has(e.id) || (e.time > now.time && minutes(e.time) <= clock + 30);
  const rank = (time: string | null | undefined) => (!time ? 1 : minutes(time) <= clock + 30 ? 0 : 2);
  const deck: (DeckItem & { order: number })[] = [
    ...schedule.filter((e) => e.done === false && !e.missed && isNow(e)).map((e) => ({
      order: rank(e.time), key: e.kind + e.id, title: e.title, late: Boolean(e.time && e.time < now.time && e.kind === "tarefa"),
      note: e.time ? `${e.time}, ${e.note}` : e.note, action: toggleAction(e), href: e.href,
      ask: isAsked(e) && e.time && e.time <= now.time ? { kind: e.kind, id: e.id, date: e.date } : undefined,
    })),
    ...tasks.map((t) => ({
      order: 1, key: `tarefa${t.id}`, title: t.title, late: isOverdue(t, now), action: act("setTaskDone", t.id),
      ask: t.due_date! < now.date ? { kind: "tarefa" as const, id: t.id, date: now.date } : undefined,
      note: t.due_date! < now.date ? `Era para ${formatRelative(t.due_date!, now.date).toLowerCase()}` : forgotNote(t.forgot) ? forgotNote(t.forgot) : t.description || "Tarefa de hoje",
    })),
  ].sort((a, b) => a.order - b.order);

  // O que vem aí e costuma ser esquecido: contas em 3 dias, feriados, datas e compromissos em 7.
  const ahead = week.filter((e) => e.date > now.date && !e.done &&
    ((e.kind === "conta" && e.date <= addDays(now.date, 3)) || e.kind === "feriado" || e.kind === "data" || (e.kind === "compromisso" && e.event?.repeat !== "semanal")));
  const lateBills = finance.bills.filter((b) => !b.paid && b.due_day < Number(now.date.slice(8)));
  const { earned, total: spent, balance } = finance.summary;
  const most = Math.max(earned, spent);
  const mood = dayMood({
    date: now.date, time: now.time, done: doneCount, total,
    stuck: tasks[0] && tasks[0].due_date! < now.date ? { title: tasks[0].title, due: tasks[0].due_date! } : undefined,
  });

  return (
    <>
      <ShrinkHeader className="pb-6">
        <div data-keep className="absolute top-0 right-5"><NewsBell /></div>
        <p data-fade className="pr-14 text-soft">{greeting(now.time)}{name && `, ${name}`}</p>
        <h1 className="mt-1 font-display">
          <span data-pin="21" className="today-weekday block w-fit first-letter:uppercase">{formatWeekday(now.date)}</span>
          <span className="mt-4 flex items-end gap-3">
            <span data-pin="27" className="today-day">{Number(now.date.slice(8))}</span>
            <span data-pin="21" className="text-3xl leading-none font-semibold tracking-tight">{formatMonthName(now.date)}</span>
          </span>
        </h1>
      </ShrinkHeader>

      {today.some((e) => e.kind === "feriado" || e.event?.category === "aniversario" || e.event?.category === "evento") && <Celebrate day={now.date} />}
      <FocusDeck items={deck} name={name} finished={total > 0 && doneCount === total} next={next && `${next.title}, às ${hhmm(next.time!)}`} />
      {mood && <CheerLine {...mood} name={name} moment={`${now.date} ${Math.floor(clock / 180)} ${doneCount}`} />}
      <NotifyPrompt />
      <QuickCapture />
      <Link href="/despertador" className="press mt-6 flex min-h-15 items-center gap-4 rounded-2xl bg-surface px-4 py-3">
        <span className="text-accent"><Icon path={ICONS.despertador} /></span>
        <span className="min-w-0 flex-1">
          <span className="block truncate">{ring ? ring.title : "Despertador"}</span>
          <span className="block text-sm text-soft">{ring ? `Toca ${formatRelative(ring.date, now.date).toLowerCase()}` : "Nenhum ligado. Toque para criar."}</span>
        </span>
        {ring && <span className="font-display text-2xl font-semibold tabular-nums">{ring.time}</span>}
      </Link>

      {mail && (
        <Link href="/emails" className="press mt-3 flex min-h-15 items-center gap-4 rounded-2xl bg-surface px-4 py-3">
          <span className="text-accent"><Icon path={ICONS.emails} /></span>
          <span className="min-w-0 flex-1">
            <span className="block">{mail.title}</span>
            <span className="block text-sm text-soft">E-mail com prazo até {formatRelative(mail.due_date!, now.date).toLowerCase()}</span>
          </span>
        </Link>
      )}

      {(ahead.length > 0 || lateBills.length > 0) && (
        <section className="mt-6 rounded-2xl bg-surface p-4">
          <h2 className="font-medium text-accent">Não esqueça</h2>
          <ul className="mt-2 grid gap-1.5">
            {lateBills.map((b) => <li key={b.id}><Link href="/gastos" className="block text-danger">{b.name} venceu dia {b.due_day} e não foi marcada como paga</Link></li>)}
            {ahead.map((e) => (
              <li key={e.kind + e.id + e.date}>
                <Link href={`/agenda?visao=dia&data=${e.date}`} className="block">{e.title}<span className="text-soft">, {formatRelative(e.date, now.date).toLowerCase()}{e.time ? ` às ${e.time}` : ""}</span></Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-9 overflow-x-clip">
        <div className="mb-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {total > 0 && <Progress done={doneCount} total={total} />}
            <h2 className="font-display text-2xl font-semibold">Seu dia</h2>
          </div>
          <NewTask />
        </div>
        {schedule.length + tasks.length > 0 ? (
          <List>
            {tasks.map((t) => <TaskItem key={t.id} task={t} now={now} />)}
            {repeated.map((title) => (
              <RepeatCard key={title} title={title} next={next?.id} href={isWater(title) ? "/agua" : "/lembretes"}
                items={schedule.filter((e) => isRepeated(e) && e.title === title).map((e) => ({ id: e.id, time: e.time!, done: Boolean(e.done), action: toggleAction(e) }))} />
            ))}
            {schedule.filter((e) => !isRepeated(e)).map((e) => <EntryRow key={e.kind + e.id} entry={e} next={e === next} past={Boolean(e.time && e.time < now.time)} />)}
          </List>
        ) : <Empty>Nada marcado para hoje.</Empty>}
        <div className="flex flex-wrap gap-x-5">
          <DailyWordButton className={more}>Palavra do dia</DailyWordButton>
          <Link href="/musica" className={more}>Música</Link>
          <Link href="/emails" className={more}>E-mails</Link>
          <Link href="/agenda" className={more}>Ver o mês</Link>
          <Link href="/tarefas" className={more}>{others > 0 ? `Mais ${others} ${others === 1 ? "tarefa" : "tarefas"} em aberto` : "Tarefas"}</Link>
          {reading && <Link href="/lembretes/leitura" className={more}>Plano de leitura</Link>}
        </div>
      </section>

      <section className="mt-8 rounded-2xl bg-surface p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-medium">Dinheiro do mês</h2>
            {most > 0 && <p className={`tabular-nums ${balance < 0 ? "text-danger" : ""}`}>{balance < 0 ? "Faltam" : "Sobram"} <Secret>{formatMoney(Math.abs(balance))}</Secret></p>}
          </div>
          {most > 0 && <EyeButton small />}
        </div>
        <Link href="/gastos" className="press block">
          {most > 0 && (
            <span className="mt-4 grid gap-3">
              {([["Ganhos", earned, "bg-earned"], ["Gastos", spent, "bg-spent"]] as const).map(([label, value, color]) => (
                <span key={label} className="grid gap-1">
                  <span className="flex justify-between text-sm text-soft"><span>{label}</span><span className="tabular-nums"><Secret>{formatMoney(value)}</Secret></span></span>
                  <span className="h-2"><span className={`block h-full rounded-r-sm ${color}`} style={{ width: `${(value / most) * 100}%` }} /></span>
                </span>
              ))}
            </span>
          )}
          <span className="mt-3 block text-sm text-soft"><SecretText text={insights(finance.summary)[0] ?? "Lance ganhos e gastos para ver quanto sobra."} /></span>
        </Link>
      </section>
    </>
  );
}
