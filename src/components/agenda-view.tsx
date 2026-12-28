"use client";

import Link from "next/link";
import { useState, type MouseEvent } from "react";
import { datesBetween, type Entry } from "@/lib/agenda";
import { addDays, formatDayMonth, formatMonth, formatMonthName, formatRelative, formatWeekday, weekday } from "@/lib/dates";
import { monthEnd, monthStart, nextMonth, previousMonth } from "@/lib/finance";
import { nextHoliday } from "@/lib/holidays";
import { act } from "@/lib/offline/act";
import { WEEKDAYS } from "@/lib/recurrence";
import { ENTRY_LEGEND, entryColor, isRoutine } from "./entry-color";
import { EntryRow } from "./entry-row";
import { EventFields } from "./event-form";
import { FormSheet } from "./form-sheet";
import { SwipeNav } from "./swipe";
import { Empty, List, PageHeader } from "./ui";

export type View = "mes" | "semana" | "dia";
const VIEWS: [View, string][] = [["mes", "Mês"], ["semana", "Semana"], ["dia", "Dia"]];
const href = (date: string, view: View) => `/agenda?visao=${view}&data=${date}`;

/** Agenda com o mês inteiro já carregado: trocar de dia ou de visão dentro dele não depende da internet. */
export function AgendaView({ entries, from: first, to: last, now, initialDate, initialView }: {
  entries: Entry[]; from: string; to: string; now: { date: string; time: string }; initialDate: string; initialView: View;
}) {
  const [{ date, view }, setPlace] = useState({ date: initialDate, view: initialView });
  const isMonth = view === "mes";
  const from = isMonth ? monthStart(date) : date;
  const to = isMonth ? monthEnd(date) : date;
  const days = datesBetween(addDays(from, -weekday(from)), addDays(to, 6 - weekday(to)));

  // O mês carregado é o do meio da grade; os dias das pontas são dos vizinhos.
  const loaded = monthStart(addDays(first, 10));
  const link = (d: string, v: View = view) => ({
    href: href(d, v),
    scroll: false,
    onClick: (event: MouseEvent) => {
      if (event.ctrlKey || event.metaKey || (v === "mes" ? monthStart(d) !== loaded : d < first || d > last)) return;
      event.preventDefault();
      setPlace({ date: d, view: v });
      window.history.replaceState(null, "", href(d, v));
    },
  });

  const step = view === "dia" ? 1 : 7;
  // Ao trocar de mês, abre no dia 1, ou em hoje no mês atual.
  const landing = (month: string) => (month === monthStart(now.date) ? now.date : month);
  const previous = isMonth ? landing(previousMonth(date)) : addDays(date, -step);
  const next = isMonth ? landing(nextMonth(date)) : addDays(date, step);
  const names = { dia: ["Dia anterior", "Próximo dia"], semana: ["Semana anterior", "Próxima semana"], mes: ["Mês anterior", "Próximo mês"] }[view];
  const holiday = nextHoliday(now.date);
  // Compromisso de toda semana já está na grade e encheria a lista.
  const highlights = isMonth ? entries.filter((e) => e.date >= from && e.date <= to && (e.kind === "feriado" || e.kind === "data" || (e.event && e.event.repeat !== "semanal"))) : [];
  const shown = days.some((d) => entries.some((e) => e.date === d));
  const arrow = "btn btn-quiet border border-line px-4";

  return (
    <>
      <PageHeader title="Agenda">
        <FormSheet title="Novo na agenda" trigger="Novo" action={act("saveEvent", null)}><EventFields date={date} /></FormSheet>
      </PageHeader>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1">
          {VIEWS.map(([value, label]) => (
            <Link key={value} {...link(date, value)} aria-current={value === view ? "true" : undefined}
              className={`inline-flex min-h-10 items-center rounded-lg px-3 text-sm ${value === view ? "bg-raised text-ink" : "text-soft hover:text-ink"}`}>{label}</Link>
          ))}
        </div>
        <div className="flex gap-1">
          <Link {...link(previous)} className={arrow} aria-label={names[0]}>‹</Link>
          <Link {...link(now.date)} className={arrow}>Hoje</Link>
          <Link {...link(next)} className={arrow} aria-label={names[1]}>›</Link>
        </div>
      </div>

      {isMonth && <h2 className="mt-5 font-display text-2xl font-semibold first-letter:uppercase">{formatMonth(date)}</h2>}
      <Link {...link(holiday.date)} className="mt-2 inline-flex min-h-10 items-center text-soft hover:text-ink">
        <span>Próximo feriado: <span className="text-danger">{holiday.name}</span>, {formatRelative(holiday.date, now.date).toLowerCase()}</span>
      </Link>
      <div className="overflow-x-clip">
      <SwipeNav previous={href(previous, view)} next={href(next, view)}>
      {isMonth ? (
        <div key={monthStart(date)} className="month-in mt-3">
          <p aria-hidden className="grid grid-cols-7 pb-1 text-center text-xs text-soft">{WEEKDAYS.map((w) => <span key={w}>{w}</span>)}</p>
          <ol className="grid grid-cols-7 gap-1">
            {days.map((d) => {
              const items = entries.filter((e) => e.date === d);
              // Na grade só aparece o que diferencia um dia do outro.
              const open = items.filter((e) => !isRoutine(e) && !e.done);
              const dayOff = items.some((e) => e.dayOff);
              const selected = d === date;
              const outside = monthStart(d) !== monthStart(date);
              return (
                <li key={d}>
                  <Link {...link(d)} aria-label={`${formatWeekday(d)}, ${formatDayMonth(d)}, ${items.length} itens`} aria-current={selected ? "date" : undefined}
                    className={`press grid min-h-15 content-start justify-items-stretch gap-1.5 rounded-xl px-1.5 pt-2 md:min-h-20 ${selected ? "bg-raised ring-2 ring-ink" : outside ? "text-soft opacity-50" : "bg-surface"}`}>
                    <span className={`text-center font-display text-lg leading-none tabular-nums ${dayOff ? "text-danger" : d === now.date ? "text-accent" : ""}`}>{Number(d.slice(8))}</span>
                    <span className="grid gap-0.5 md:hidden">
                      {open.slice(0, 3).map((e) => <span key={e.kind + e.id} className={`h-1.25 rounded-full ${entryColor(e)}`} />)}
                    </span>
                    <span className="hidden gap-0.5 pb-1 text-xs md:grid">
                      {open.slice(0, 2).map((e) => <span key={e.kind + e.id} className="flex min-w-0 items-center gap-1"><span className={`h-3 w-1 shrink-0 rounded-full ${entryColor(e)}`} /><span className="truncate">{e.title}</span></span>)}
                      {open.length > 2 && <span className="opacity-70">mais {open.length - 2}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
          <ul aria-label="Cores da grade" className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-soft">
            {ENTRY_LEGEND.map(([color, label]) => <li key={label} className="flex items-center gap-1.5"><span className={`h-1.25 w-4 rounded-full ${color}`} />{label}</li>)}
          </ul>
        </div>
      ) : (
      <ol className="mt-5 grid grid-cols-7 gap-1">
        {days.map((d) => {
          const open = entries.filter((e) => e.date === d && !e.done);
          const count = open.length;
          const chosen = d === date && view === "dia";
          return (
            <li key={d}>
              <Link {...link(d, "dia")} aria-label={`${formatWeekday(d)}, ${formatDayMonth(d)}, ${count} em aberto`}
                aria-current={d === date && view === "dia" ? "date" : undefined}
                className={`grid min-h-16 content-center justify-items-center gap-0.5 rounded-lg ${chosen ? "bg-raised ring-2 ring-ink" : "bg-surface"}`}>
                <span className="text-xs opacity-75">{WEEKDAYS[weekday(d)]}</span>
                <span className={`font-display text-lg tabular-nums ${open.some((e) => e.dayOff) ? "text-danger" : d === now.date ? "text-accent" : ""}`}>{Number(d.slice(8))}</span>
                <span className="flex h-1.25 w-8 gap-0.5">
                  {open.filter((e) => !isRoutine(e)).slice(0, 3).map((e) => <span key={e.kind + e.id} className={`flex-1 rounded-full ${entryColor(e)}`} />)}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      )}
      </SwipeNav>
      </div>

      {(view === "semana" ? days : [date]).map((d) => {
        const items = entries.filter((e) => e.date === d);
        const main = items.filter((e) => !isRoutine(e));
        const routine = items.filter(isRoutine);
        if (view === "semana" && !items.length) return null;
        const rows = (list: Entry[]) => (
          <List>
            {list.map((e) => <EntryRow key={e.kind + e.id} entry={e} past={d < now.date || (d === now.date && Boolean(e.time && e.time < now.time))} />)}
          </List>
        );
        return (
          <section key={d} className="mt-7">
            <h2 className="mb-1 font-medium text-soft first-letter:uppercase">
              {formatWeekday(d)}, {formatDayMonth(d)}{d === now.date && ` (${formatRelative(d, now.date).toLowerCase()})`}
            </h2>
            {main.length ? rows(main) : view !== "semana" && <Empty>{routine.length ? "Nada além da rotina." : "Dia livre."}</Empty>}
            {routine.length > 0 && (
              <details key={view} open={view === "dia"} className="mt-2">
                <summary className="flex min-h-11 items-center justify-between gap-3 text-soft">
                  <span>Rotina do dia</span><span className="text-sm tabular-nums">{routine.filter((e) => e.done).length} de {routine.length} feitos</span>
                </summary>
                {rows(routine)}
              </details>
            )}
          </section>
        );
      })}
      {highlights.length > 0 && (
        <section className="mt-9">
          <h2 className="mb-1 font-medium text-soft">Em {formatMonthName(date)}</h2>
          <List>
            {highlights.map((e) => (
              <li key={e.kind + e.id + e.date}>
                <Link {...link(e.date)} className="flex items-center gap-4 py-3">
                  <span className={`grid w-11 shrink-0 justify-items-center ${e.dayOff ? "text-danger" : ""}`}>
                    <span className="font-display text-2xl leading-none font-semibold tabular-nums">{Number(e.date.slice(8))}</span>
                    <span className="text-xs text-soft">{WEEKDAYS[weekday(e.date)]}</span>
                  </span>
                  <span aria-hidden className={`w-1 shrink-0 self-stretch rounded-full ${entryColor(e)}`} />
                  <span className="min-w-0 flex-1"><span className="block break-words">{e.title}</span><span className="block text-sm text-soft">{e.note}{e.time && `, às ${e.time}`}</span></span>
                </Link>
              </li>
            ))}
          </List>
        </section>
      )}
      {view === "semana" && !shown && <div className="mt-7"><Empty>Semana livre.</Empty></div>}
    </>
  );
}
