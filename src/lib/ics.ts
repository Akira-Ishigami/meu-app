import { addDays, diffDays, hhmm, weekday } from "./dates";
import type { CalendarEvent } from "./agenda";
import { nextOccurrence, type Rule } from "./recurrence";
import { isWater } from "./water";

export type CalendarFeed = {
  reminders: (Rule & { id: string; title: string; done: boolean })[];
  tasks: { id: string; title: string; date: string; time: string }[];
  events: { id: string; title: string; date: string; time: string; repeat: CalendarEvent["repeat"] }[];
  alarms: { id: string; title: string; time: string; weekdays: number[]; once_on: string | null }[];
};

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const byDay = (days: number[]) => (days.length === 7 ? "FREQ=DAILY" : `FREQ=WEEKLY;BYDAY=${[...days].sort().map((d) => DAYS[d]).join(",")}`);
const stamp = (date: string, time: string) => `${date.replaceAll("-", "")}T${hhmm(time).replace(":", "")}00`;
const escape = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\s*[\r\n]+\s*/g, " ");

/** O formato pede linhas de até 75 bytes: o resto continua na linha de baixo, depois de um espaço. */
function fold(line: string): string {
  const lines = [""];
  let size = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (size + bytes > 73) { lines.push(" "); size = 1; }
    lines[lines.length - 1] += char;
    size += bytes;
  }
  return lines.join("\r\n");
}

function ruleOf(r: Rule): string {
  const until = r.end_date ? `;UNTIL=${stamp(r.end_date, "23:59")}` : "";
  if (r.frequency === "unica") return "";
  if (r.frequency === "diaria") return "FREQ=DAILY" + until;
  if (r.frequency === "semanal") return byDay(r.weekdays) + until;
  // Dia 31 em mês mais curto cai no último dia, como no app.
  const day = r.month_day ?? 1;
  const days = day > 28 ? `${Array.from({ length: day - 27 }, (_, i) => 28 + i).join(",")};BYSETPOS=-1` : day;
  return `FREQ=MONTHLY;BYMONTHDAY=${days}${until}`;
}

/** Calendário que o iPhone assina: ele guarda os horários e avisa mesmo sem internet. */
export function buildCalendar(feed: CalendarFeed, today: string, { water = false, now = new Date() } = {}): string {
  const created = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Meu Dia//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Meu Dia", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  // Horário sem fuso: toca na hora local do celular. "before" acrescenta um aviso minutos antes.
  const add = (kind: string, id: string, title: string, date: string, time: string, rule = "", before = 0) => out.push(
    "BEGIN:VEVENT", `UID:${kind}-${id}@meu-dia`, `DTSTAMP:${created}`, `DTSTART:${stamp(date, time)}`, "DURATION:PT10M", ...(rule ? [`RRULE:${rule}`] : []),
    `SUMMARY:${escape(title)}`, "TRANSP:TRANSPARENT",
    ...(before ? [0, before] : [0]).flatMap((m) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(title)}`, `TRIGGER:${m ? `-PT${m}M` : "PT0S"}`, "END:VALARM"]),
    "END:VEVENT");

  for (const r of feed.reminders) {
    if (isWater(r.title) && !water) continue;
    // Já respondido hoje: começa na próxima vez.
    const first = nextOccurrence(r, { date: r.done ? addDays(today, 1) : today, time: "00:00" });
    if (first) add("lembrete", r.id, r.title, first, r.time, ruleOf(r));
  }
  for (const t of feed.tasks) add("tarefa", t.id, t.title, t.date, t.time);
  for (const e of feed.events)
    add("compromisso", e.id, e.title, e.date, e.time, e.repeat === "semanal" ? "FREQ=WEEKLY" : e.repeat === "anual" ? "FREQ=YEARLY" : "", 30);
  for (const a of feed.alarms) {
    const days = a.weekdays;
    const first = days.length ? Array.from({ length: 7 }, (_, i) => addDays(today, i)).find((d) => days.includes(weekday(d)))! : a.once_on;
    if (first && diffDays(today, first) >= 0) add("despertador", a.id, a.title, first, a.time, days.length ? byDay(days) : "");
  }
  return [...out, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
