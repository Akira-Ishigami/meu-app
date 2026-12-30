import { useSyncExternalStore } from "react";
import { nowLocal } from "./dates";
import type { Clip } from "./music";
import { MAX_SEEN } from "./youtube";

/**
 * O YouTube não entrega o histórico da conta nem onde o vídeo parou. Este é o do Meu Dia:
 * fica no banco, para continuar em outro aparelho, com uma cópia aqui para abrir na hora.
 * `at` é quando tocou por último. `position` e `length` são em segundos.
 */
export type Seen = Clip & { at: number; position?: number; length?: number; queue?: Clip[] };
const KEY = "meu-dia-youtube-historico";
const SEND_EVERY = 20_000;
/** Música e vídeo curto recomeçam ao tocar de novo pela lista. */
const SHORT = 8 * 60;

export const clipOf = ({ id, title, note, cover, time }: Clip): Clip => ({ id, title, note, cover, time });

const sorted = (list: Seen[]) => list.sort((a, b) => b.at - a.at).slice(0, MAX_SEEN);
export const putSeen = (list: Seen[], seen: Seen): Seen[] => sorted([{ ...list.find((s) => s.id === seen.id), ...seen }, ...list.filter((s) => s.id !== seen.id)]);
/** De cada vídeo vale o registro mais novo, daqui ou do banco. */
export function mergeSeen(here: Seen[], saved: Seen[]): Seen[] {
  const all = new Map(here.map((s) => [s.id, s]));
  for (const s of saved) if (s.at >= (all.get(s.id)?.at ?? 0)) all.set(s.id, s);
  return sorted([...all.values()]);
}

/** Segundo de onde continuar. Zero: do começo, porque mal começou ou já terminou. */
export function resumeAt(seen?: Seen, evenShort = false): number {
  const { position = 0, length = 0 } = seen ?? {};
  if (position < 10 || (length && position >= Math.min(length - 15, length * 0.97))) return 0;
  return !evenShort && length < SHORT ? 0 : Math.floor(position);
}
export const lastUnfinished = (list: Seen[]) => list.slice(0, 5).find((s) => resumeAt(s, true) > 0);

export function byDay(list: Seen[]): { day: string; clips: Seen[] }[] {
  const days: { day: string; clips: Seen[] }[] = [];
  for (const seen of list) {
    const { date: day } = nowLocal(new Date(seen.at));
    const last = days.at(-1);
    if (last?.day === day) last.clips.push(seen);
    else days.push({ day, clips: [seen] });
  }
  return days;
}

/** A primeira versão guardava só o dia. */
export const readSeen = (saved: unknown): Seen[] =>
  sorted((Array.isArray(saved) ? saved : []).flatMap((s: Seen & { day?: string }, i) => {
    const { day, ...rest } = s;
    const at = s.at ?? Date.parse(`${day}T12:00:00-04:00`) - i;
    return at ? [{ ...rest, at }] : [];
  }).filter((s, i, all) => all.findIndex((o) => o.id === s.id) === i));

const NONE: Seen[] = [];
const listeners = new Set<() => void>();
let kept: Seen[] | undefined;
export function seenVideos(): Seen[] {
  if (!kept) {
    try { kept = readSeen(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { kept = NONE; }
  }
  return kept;
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => void listeners.delete(listener); };
export const useSeen = () => useSyncExternalStore(subscribe, seenVideos, () => NONE);
export const seenVideo = (id: string) => seenVideos().find((s) => s.id === id);
function keep(list: Seen[]) {
  kept = list;
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* Sem espaço: vale só até fechar o app. */ }
  listeners.forEach((l) => l());
}

const URL = "/api/youtube/historico";
/** `keepalive` deixa o envio terminar mesmo com o app fechando. Sem internet, fica só neste aparelho. */
async function send(body: Omit<Seen, "at">) {
  try {
    const response = await fetch(URL, { method: "POST", keepalive: true, headers: { "x-meu-dia": "1", "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const { at } = await response.json();
    // Vale o relógio do servidor, igual para todos os aparelhos.
    if (typeof at === "number" && seenVideo(body.id)) keep(sorted(seenVideos().map((s) => (s.id === body.id ? { ...s, at } : s))));
  } catch { /* O próximo envio leva a posição atual. */ }
}

let pending: Seen | undefined;
let sentAt = 0;
/** Manda agora o que falta: ao pausar, sair ou fechar. */
export function flushSeen() {
  if (!pending) return;
  const { position, length } = pending;
  void send({ ...clipOf(pending), position, length });
  pending = undefined;
  sentAt = Date.now();
}
/** Começou a tocar. A posição guardada fica como estava. */
export function markSeen(clip: Clip, queue: Clip[]) {
  flushSeen();
  const rest = queue.map(clipOf);
  keep(putSeen(seenVideos(), { ...clipOf(clip), queue: rest, at: Date.now() }));
  void send({ ...clipOf(clip), queue: rest });
  sentAt = Date.now();
}
export function savePosition(clip: Clip, position: number, length: number) {
  const old = seenVideo(clip.id);
  if (old?.position === position && old.length === length) return;
  if (pending && pending.id !== clip.id) flushSeen();
  pending = { ...clipOf(clip), position, length, at: Date.now() };
  keep(putSeen(seenVideos(), pending));
  if (Date.now() - sentAt >= SEND_EVERY) flushSeen();
}
/** Traz o que tocou nos outros aparelhos. */
export async function syncSeen() {
  try {
    const { items } = await (await fetch(URL)).json();
    if (Array.isArray(items)) keep(mergeSeen(seenVideos(), items));
  } catch { /* Sem internet: fica a cópia daqui. */ }
}
