import { expect, it } from "vitest";
import { isQuiet, phraseList } from "@/lib/notify";
import { alarmRings, describeDays, dueRing, isOn, momentOf, nextDate, nextRing, question, type Alarm } from "@/lib/ring";
import { alarmSchema, notifySchema, taskSchema } from "@/lib/schemas";

const alarm: Alarm = { id: "a", title: "Acordar", kind: "acordar", time: "06:00:00", weekdays: [1, 2, 3, 4, 5], once_on: null, math: true, level: "media", tone: "classico", active: true, updated_at: "2026-12-01T00:00:00Z" };
const none = { stopped: [], snooze: {} };
const at = (time: string, date = "2026-12-28") => momentOf(date, time); // segunda-feira

it("toca na hora, no dia certo, até ser desligado", () => {
  const rings = alarmRings([alarm], ["2026-12-27", "2026-12-28"]);
  expect(rings.map((r) => r.date)).toEqual(["2026-12-28"]);
  expect(dueRing(rings, none, at("05:59"))).toBeUndefined();
  expect(dueRing(rings, none, at("06:00"))?.title).toBe("Acordar");
  // Fechar e abrir de novo não escapa das contas.
  expect(dueRing(rings, none, at("08:59"))).toBeDefined();
  expect(dueRing(rings, none, at("09:00"))).toBeUndefined();
  expect(dueRing(rings, { ...none, stopped: [rings[0].key] }, at("06:00"))).toBeUndefined();
  expect(dueRing(rings, { ...none, snooze: { [rings[0].key]: at("06:10") } }, at("06:09"))).toBeUndefined();
  expect(dueRing(rings, { ...none, snooze: { [rings[0].key]: at("06:10") } }, at("06:10"))).toBeDefined();
  expect(alarmRings([{ ...alarm, active: false }], ["2026-12-28"])).toEqual([]);
});

it("não toca atrasado o que foi criado depois da hora, e atravessa a meia-noite", () => {
  const late = alarmRings([{ ...alarm, updated_at: "2026-12-28T10:20:30Z" }], ["2026-12-28"]); // 06:20 em Porto Velho
  expect(dueRing(late, none, at("06:21"))).toBeUndefined();
  const night = alarmRings([{ ...alarm, time: "23:50" }], ["2026-12-28"]);
  expect(dueRing(night, none, at("00:05", "2026-12-29"))).toBeDefined();
});

it("sabe o próximo e o que toca uma vez só", () => {
  const once: Alarm = { ...alarm, id: "b", title: "Voo", weekdays: [], once_on: "2026-12-28", time: "05:00" };
  expect(nextRing(alarmRings([alarm, once], ["2026-12-28", "2026-12-29"]), at("05:00"))?.title).toBe("Acordar");
  expect([isOn(once, at("04:59")), isOn(once, at("05:00")), isOn(alarm, at("23:00"))]).toEqual([true, false, true]);
  expect([nextDate("05:00", { date: "2026-12-31", time: "05:00" }), nextDate("05:01", { date: "2026-12-31", time: "05:00" })]).toEqual(["2027-01-01", "2026-12-31"]);
  expect([describeDays(alarm, "2026-12-28"), describeDays(once, "2026-12-28"), describeDays({ ...alarm, weekdays: [6, 0] }, "2026-12-28")]).toEqual(["Segunda a sexta", "Uma vez, hoje", "Fim de semana"]);
});

it("as contas batem e não têm resposta negativa", () => {
  for (const level of ["facil", "media", "dificil"] as const) for (let i = 0; i < 500; i++) {
    const { text, answer } = question(level);
    expect(Function(`return ${text.replace("x", "*")}`)()).toBe(answer);
    expect(answer).toBeGreaterThanOrEqual(0);
  }
});

it("silêncio vira a noite e as frases entram limpas", () => {
  const night = { quiet_from: "22:00", quiet_to: "06:00" };
  expect(["21:59", "22:00", "03:00", "06:00"].map((t) => isQuiet(night, t))).toEqual([false, true, true, false]);
  expect(isQuiet({ quiet_from: null, quiet_to: null }, "03:00")).toBe(false);
  expect(phraseList(" Bora \n\nBora\nVamos")).toEqual(["Bora", "Vamos"]);
});

it("confere os formulários", () => {
  const form = { title: "Acordar", kind: "acordar", time: "06:00", weekdays: ["1"], once_on: null, tone: "forte" };
  expect(alarmSchema.parse(form)).toMatchObject({ math: false, level: "media", active: true, weekdays: [1] });
  expect(alarmSchema.safeParse({ ...form, tone: "x" }).success).toBe(false);
  const task = { title: "x", description: "", priority: "media", status: "pendente", rings: "on" };
  expect(taskSchema.safeParse(task).success).toBe(false);
  expect(taskSchema.parse({ ...task, due_date: "2026-12-28", due_time: "10:00" }).rings).toBe(true);
  const notify = { tone: "sino", every_minutes: "15", phrases: "", quiet_from: "22:00", quiet_to: "" };
  expect(notifySchema.safeParse(notify).success).toBe(false);
  expect(notifySchema.parse({ ...notify, quiet_to: "06:00" })).toMatchObject({ every_minutes: 15, tasks: false });
});
