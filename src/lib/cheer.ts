import { FRASES, type Mood } from "@/data/apoio";
import { diffDays } from "./dates";

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

export function greeting(time: string): string {
  const hour = Number(time.slice(0, 2));
  return hour < 5 || hour >= 18 ? "Boa noite" : hour < 12 ? "Bom dia" : "Boa tarde";
}

/** Sem nome cadastrado, tira o espaço dele da frase sem deixar vírgula sobrando. */
export function fill(text: string, name: string, task = ""): string {
  const first = firstName(name);
  const phrase = first ? text.replaceAll("{nome}", first) : text.replace(/^\{nome\}, /, "").replaceAll(/, \{nome\}(, )?/g, (_, more) => (more ? ", " : ""));
  const done = phrase.replaceAll("{tarefa}", task.length > 60 ? `${task.slice(0, 57)}...` : task);
  return done.replace(/^(["“]?)(\p{Ll})/u, (_, quote, letter) => quote + letter.toUpperCase());
}

/** Como o dia está indo, para escolher o tom da frase. */
export function dayMood({ date, time, done, total, stuck }: {
  date: string; time: string; done: number; total: number;
  /** Tarefa atrasada mais antiga. */
  stuck?: { title: string; due: string };
}): { mood: Mood; task?: string } | null {
  if (!total) return null;
  const hour = Number(time.slice(0, 2));
  if (done >= total) return { mood: "tudo" };
  if (hour >= 19 || hour < 5) return { mood: "calma" };
  // Cutuca pela tarefa parada em metade do dia; na outra, fala do andamento.
  if (stuck && diffDays(stuck.due, date) >= 2 && (!done || Math.floor(hour / 3) % 2)) return { mood: "parada", task: stuck.title };
  if (done > 0) return { mood: "andando" };
  return hour >= 10 ? { mood: "parado" } : null;
}

/** Sorteia entre as que ainda não saíram. Quando acabam, recomeça sem repetir a última. */
export function draw(size: number, used: number[], random = Math.random): { index: number; used: number[] } {
  const known = used.filter((i) => i < size);
  const free = (list: number[]) => Array.from({ length: size }, (_, i) => i).filter((i) => !list.includes(i));
  const before = free(known).length ? known : known.slice(-1);
  const options = free(before);
  const index = options[Math.floor(random() * options.length)] ?? 0;
  return { index, used: [...before, index] };
}

const USED = "meu-dia-frases";

/** Próxima frase da lista. O aparelho lembra quais já apareceram. */
export function nextFrom(kind: string, list: readonly string[], name: string, task = ""): string {
  let history: Partial<Record<string, number[]>> = {};
  try { history = JSON.parse(localStorage.getItem(USED) ?? "{}") ?? {}; } catch { /* recomeça */ }
  const { index, used } = draw(list.length, history[kind] ?? []);
  localStorage.setItem(USED, JSON.stringify({ ...history, [kind]: used }));
  return fill(list[index], name, task);
}

export const nextPhrase = (mood: Mood, name: string, task = "") => nextFrom(mood, FRASES[mood], name, task);
