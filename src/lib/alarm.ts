import type { Entry } from "./agenda";
import type { NotifySettings } from "./notify";

export type AlarmItem = { key: string; title: string; time: string; kind: Entry["kind"]; id: string; date: string; rings?: boolean };

/** O que tem hora marcada e ainda não foi feito. */
export const alarmItems = (entries: Entry[], today: string): AlarmItem[] =>
  // Respondido o copo das 11h, o das 9h não volta a ser cobrado.
  entries.filter((e) => e.date === today && e.time && e.done === false && !e.missed && !entries.some((o) => o.title === e.title && o.date === e.date && o.time! > e.time! && (o.done || o.missed)) && (e.kind === "lembrete" || e.kind === "tarefa" || e.kind === "leitura"))
    .map((e) => ({ key: `${e.kind}${e.id}${e.date}`, title: e.title, time: e.time!, kind: e.kind, id: e.id, date: e.date, rings: e.rings }));

/** O que já chegou na hora. Do que se repete no dia (beber água), só o mais recente. */
export const dueItems = <T extends { title: string; time: string }>(items: T[], time: string): T[] => {
  const due = items.filter((i) => i.time <= time);
  return due.filter((i) => !due.some((other) => other !== i && other.title === i.title && other.time > i.time));
};

/** Fica só com os tipos que a pessoa quer receber. */
export const wanted = (items: AlarmItem[], s: NotifySettings) =>
  items.filter((i) => (i.kind === "tarefa" ? s.tasks : i.kind === "leitura" ? s.reading : s.reminders));
