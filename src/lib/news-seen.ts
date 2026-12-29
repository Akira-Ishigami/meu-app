"use client";

const SEEN = "meu-dia-noticias-vistas";
let before: string | undefined;

/** Até onde a pessoa já tinha visto ao abrir a tela: as mais novas que isso ganham a marca. */
export const seenBefore = () => (before ??= localStorage.getItem(SEEN) ?? "");
export function markSeen(newest: string) {
  seenBefore();
  if (newest > (localStorage.getItem(SEEN) ?? "")) localStorage.setItem(SEEN, newest);
  return () => { before = undefined; };
}
/** Na primeira vez, conta só as de um dia para cá. */
export function countNew(times: string[], now = Date.now()) {
  const since = localStorage.getItem(SEEN) ?? new Date(now - 86_400_000).toISOString();
  return times.filter((t) => t > since).length;
}
