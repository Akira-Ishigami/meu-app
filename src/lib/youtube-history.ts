import { nowLocal } from "./dates";
import type { Clip } from "./music";

/** O YouTube não entrega o histórico da conta a outros apps. Este é o do Meu Dia, guardado no aparelho. */
export type Seen = Clip & { day: string };
const KEY = "meu-dia-youtube-historico";
const MAX = 200;

/** O mais novo primeiro, e um vídeo aparece uma vez por dia. */
export const addSeen = (list: Seen[], clip: Clip, day: string): Seen[] => [{ ...clip, day }, ...list.filter((s) => s.id !== clip.id || s.day !== day)].slice(0, MAX);

export function byDay(list: Seen[]): { day: string; clips: Seen[] }[] {
  const days: { day: string; clips: Seen[] }[] = [];
  for (const seen of list) {
    const last = days.at(-1);
    if (last?.day === seen.day) last.clips.push(seen);
    else days.push({ day: seen.day, clips: [seen] });
  }
  return days;
}

const NONE: Seen[] = [];
const listeners = new Set<() => void>();
let kept: Seen[] | undefined;
export function seenVideos(): Seen[] {
  if (!kept) {
    try { const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]"); kept = Array.isArray(saved) ? saved : NONE; } catch { kept = NONE; }
  }
  return kept;
}
export const noVideos = () => NONE;
export const onSeen = (listener: () => void) => { listeners.add(listener); return () => void listeners.delete(listener); };
export function markSeen(clip: Clip) {
  kept = addSeen(seenVideos(), clip, nowLocal().date);
  try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* Sem espaço: vale só até fechar o app. */ }
  listeners.forEach((l) => l());
}
