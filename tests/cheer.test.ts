import { expect, it } from "vitest";
import { FRASES } from "@/data/apoio";
import { dueItems } from "@/lib/alarm";
import { dayMood, draw, fill, greeting } from "@/lib/cheer";

it("escolhe o tom pelo andamento do dia", () => {
  const day = { date: "2026-12-28", time: "14:00", done: 0, total: 5 };
  const old = { title: "Luz", due: "2026-12-26" };
  expect(dayMood({ ...day, total: 0 })).toBeNull();
  expect(dayMood({ ...day, time: "08:00" })).toBeNull();
  expect(dayMood(day)).toEqual({ mood: "parado" });
  expect(dayMood({ ...day, done: 2 })).toEqual({ mood: "andando" });
  expect(dayMood({ ...day, done: 5, stuck: old })).toEqual({ mood: "tudo" });
  expect(dayMood({ ...day, time: "21:00", stuck: old })).toEqual({ mood: "calma" });
  expect(dayMood({ ...day, stuck: old })).toEqual({ mood: "parada", task: "Luz" });
  expect(dayMood({ ...day, done: 1, time: "10:00", stuck: old })).toEqual({ mood: "parada", task: "Luz" });
  expect(dayMood({ ...day, done: 1, stuck: old })).toEqual({ mood: "andando" });
});

it("não repete frase até todas aparecerem, nem na virada da rodada", () => {
  let used: number[] = [];
  const seen: number[] = [];
  for (let i = 0; i < 40; i++) {
    const next = draw(10, used);
    used = next.used;
    seen.push(next.index);
  }
  expect(new Set(seen.slice(0, 10)).size).toBe(10);
  seen.slice(1).forEach((index, i) => expect(index).not.toBe(seen[i]));
  // Lista que encolheu depois de editada.
  expect(draw(2, [0, 7, 9]).index).toBe(1);
});

it("as frases ficam certas com e sem nome", () => {
  const all = Object.values(FRASES).flat();
  expect(new Set(all).size).toBe(all.length);
  for (const text of all) for (const name of ["Pessoa Teste", ""]) {
    const done = fill(text, name, "luz");
    expect(done).not.toMatch(/[{}]|\s,|,,|^,|,\.|,$|\s$/);
    expect(done).toMatch(/^"?\p{Lu}/u);
    if (name) expect(done).not.toContain("Teste");
  }
  expect([greeting("04:59"), greeting("05:00"), greeting("12:00"), greeting("18:00")]).toEqual(["Boa noite", "Bom dia", "Boa tarde", "Boa noite"]);
});
it("lembra só do que já chegou na hora, sem acumular o repetido", () => {
  const items = [["Água", "09:00"], ["Água", "10:00"], ["Almoçar", "12:00"], ["Água", "15:00"]].map(([title, time]) => ({ title, time }));
  expect(dueItems(items, "12:00").map((i) => i.title + i.time)).toEqual(["Água10:00", "Almoçar12:00"]);
  expect(dueItems(items, "08:59")).toEqual([]);
});

