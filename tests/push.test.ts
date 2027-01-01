import { expect, it } from "vitest";
import { isPushService, pushDue, pushPayload, pushTopic, pushWait, type PushPerson } from "@/lib/push";

const daily = { frequency: "diaria" as const, weekdays: [], month_day: null, start_date: "2026-12-01", end_date: null, kind: "geral", done: false };
const person = (change: Partial<PushPerson> = {}): PushPerson => ({
  user_id: "u", name: "Ana Maria", settings: null, devices: [], tasks: [], alarms: [],
  reminders: [
    { ...daily, id: "a", title: "Beber água", time: "07:00:00", done: true },
    { ...daily, id: "b", title: "Beber água", time: "09:00:00" },
    { ...daily, id: "c", title: "Beber água", time: "11:00:00" },
  ], ...change,
});
const at = (time: string, p = person()) => pushDue(p, { date: "2026-12-28", time }, () => 0);

it("avisa na hora, conta o copo e abre a tela da água", () => {
  expect(at("08:59")).toEqual([]);
  expect(at("09:00")).toMatchObject([{ title: "Beber água", url: "/agua", key: "lembrete:b:2026-12-28:09:00:0" }]);
  expect(at("09:00")[0].body).toMatch(/^Copo 2 de 3\. /);
});
it("insiste no máximo mais duas vezes, com chaves diferentes", () => {
  const every = 10;
  const keys = Array.from({ length: 110 }, (_, m) => at(`${String(9 + Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`)[0]?.key).filter(Boolean);
  expect(new Set(keys).size).toBe(3);
  expect(keys.length).toBeLessThanOrEqual(30 * (every / 5));
});
it("só cobra o copo mais recente e respeita silêncio, tipo desligado e texto escondido", () => {
  expect(at("11:00").map((d) => d.key.split(":")[1])).toEqual(["c"]);
  const settings = { reminders: true, tasks: true, reading: true, tone: "suave" as const, every_minutes: 10, quiet_from: null, quiet_to: null, phrases: "", show_title: true };
  expect(at("09:00", person({ settings: { ...settings, reminders: false } }))).toEqual([]);
  expect(at("09:00", person({ settings: { ...settings, quiet_from: "08:00:00", quiet_to: "10:00:00" } }))).toEqual([]);
  expect(at("09:00", person({ settings: { ...settings, show_title: false } }))).toMatchObject([{ title: "Meu Dia", body: "Tem algo na hora." }]);
});
it("só aceita serviços de aviso conhecidos", () => {
  expect(isPushService("https://web.push.apple.com/abc")).toBe(true);
  for (const bad of ["http://web.push.apple.com/a", "https://web.push.apple.com.mal.com/a", "https://169.254.169.254/", "nada"]) expect(isPushService(bad)).toBe(false);
});
it("o teste sai até no silêncio e uma vez por pedido", () => {
  const settings = { reminders: true, tasks: true, reading: true, tone: "suave" as const, every_minutes: 10, quiet_from: "08:00:00", quiet_to: "10:00:00", phrases: "", show_title: true };
  expect(at("09:00", person({ settings, test: "2026-12-28T13:00:00Z" })).map((d) => d.key)).toEqual(["teste:2026-12-28T13:00:00Z"]);
});
it("o despertador chama no silêncio: acordar cinco vezes, dormir duas", () => {
  const settings = { reminders: true, tasks: true, reading: true, tone: "suave" as const, every_minutes: 10, quiet_from: "22:00:00", quiet_to: "07:00:00", phrases: "", show_title: true };
  const alarms = [{ id: "x", title: "Acordar", kind: "acordar" as const, time: "06:00:00" }, { id: "y", title: "Dormir", kind: "dormir" as const, time: "22:30:00" }];
  const keys = (times: string[]) => new Set(times.flatMap((t) => at(t, person({ settings, alarms, reminders: [] }))).map((d) => d.key)).size;
  expect(keys(["05:59", "06:00", "06:01", "06:02", "06:03", "06:04", "06:05"])).toBe(5);
  expect(keys(["22:29", "22:30", "22:31", "22:32", "22:33"])).toBe(2);
});
it("a leitura abre a Bíblia e o conteúdo segue o formato que o iPhone mostra sozinho", () => {
  const [push] = at("21:00", person({ reminders: [{ ...daily, id: "l", title: "Leitura bíblica", kind: "leitura_biblica", time: "21:00:00" }] }));
  expect(push.url).toBe("/biblia");
  expect(JSON.parse(pushPayload(push, "https://app.exemplo"))).toMatchObject({ web_push: 8030, notification: { title: "Leitura bíblica", navigate: "https://app.exemplo/biblia" } });
});
it("sem internet, o aviso espera e só o último do mesmo item chega", () => {
  expect(pushWait("lembrete:a")).toBe(14400);
  expect(pushWait("despertador:a")).toBe(900);
  expect(pushTopic("lembrete:a")).toMatch(/^[\w-]{32}$/);
  expect(pushTopic("lembrete:a")).not.toBe(pushTopic("lembrete:b"));
});
