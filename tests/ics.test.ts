import { expect, it } from "vitest";
import { buildCalendar, type CalendarFeed } from "@/lib/ics";
import { sleepLength } from "@/lib/ring";

const rule = { frequency: "diaria" as const, weekdays: [], month_day: null, time: "08:00:00", start_date: "2026-12-01", end_date: null, done: false };
const feed = (change: Partial<CalendarFeed>): CalendarFeed => ({ reminders: [], tasks: [], events: [], alarms: [], ...change });
const build = (change: Partial<CalendarFeed>, options = {}) => buildCalendar(feed(change), "2026-12-29", options);

it("monta as repetições do mesmo jeito que o app", () => {
  expect(build({ reminders: [{ ...rule, id: "a", title: "Almoço" }] })).toMatch(/DTSTART:20261229T080000\r\nDURATION:PT10M\r\nRRULE:FREQ=DAILY\r\nSUMMARY:Almoço/);
  // 29/12/2026 é terça: a próxima quinta é 31.
  expect(build({ reminders: [{ ...rule, id: "a", title: "x", frequency: "semanal", weekdays: [4, 1], end_date: "2027-01-31" }] })).toMatch(/DTSTART:20261231T[^]*RRULE:FREQ=WEEKLY;BYDAY=MO,TH;UNTIL=20270131T235900/);
  expect(build({ reminders: [{ ...rule, id: "a", title: "x", frequency: "mensal", month_day: 31 }] })).toMatch(/DTSTART:20261231T[^]*BYMONTHDAY=28,29,30,31;BYSETPOS=-1/);
  expect(build({ reminders: [{ ...rule, id: "a", title: "x", frequency: "mensal", month_day: 5 }] })).toMatch(/DTSTART:20270105T[^]*BYMONTHDAY=5\r/);
});
it("todo item tem alerta na hora, e compromisso também 30 minutos antes", () => {
  const text = build({
    tasks: [{ id: "t", title: "Pagar", date: "2026-12-30", time: "09:00:00" }],
    events: [{ id: "e", title: "Dentista", date: "2027-01-02", time: "14:00:00", repeat: "nenhuma" }],
    alarms: [{ id: "s", title: "Dormir", time: "22:30:00", weekdays: [0, 1, 2, 3, 4, 5, 6], once_on: null }, { id: "w", title: "Acordar", time: "06:40:00", weekdays: [1], once_on: null }, { id: "v", title: "Velho", time: "06:40:00", weekdays: [], once_on: "2026-12-01" }],
  });
  expect(text.match(/TRIGGER:PT0S/g)).toHaveLength(4);
  expect(text.match(/TRIGGER:-PT30M/g)).toHaveLength(1);
  expect(text).toContain("DTSTART:20270104T064000");
  expect(text).not.toContain("Velho");
});
it("pula o que já foi respondido hoje, o que acabou e a água, se não for pedida", () => {
  expect(build({ reminders: [{ ...rule, id: "a", title: "x", done: true }] })).toContain("DTSTART:20261230T");
  expect(build({ reminders: [{ ...rule, id: "a", title: "x", end_date: "2026-12-20" }] })).not.toContain("VEVENT");
  const water = { reminders: [{ ...rule, id: "a", title: "Beber água" }] };
  expect(build(water)).not.toContain("VEVENT");
  expect(build(water, { water: true })).toContain("SUMMARY:Beber água");
});
it("protege o formato contra títulos estranhos e linhas longas", () => {
  const title = "Ação; remédio, já\nEND:VEVENT " + "ã".repeat(80);
  const text = build({ tasks: [{ id: "t", title, date: "2026-12-30", time: "09:00:00" }] });
  expect(text.match(/^END:VEVENT/gm)).toHaveLength(1);
  expect(text).toContain("SUMMARY:Ação\\; remédio\\, já END:VEVENT");
  for (const line of text.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  expect(text.replaceAll("\r\n ", "")).toContain("ã".repeat(80));
});
it("conta o sono passando da meia-noite", () => {
  expect(sleepLength("22:30", "06:40")).toBe("8h10");
  expect(sleepLength("01:00", "09:00")).toBe("8h");
});
