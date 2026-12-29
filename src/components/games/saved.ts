"use client";

import { useMemo, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Partida e recorde ficam só neste aparelho. `start` precisa ser uma constante. */
export function useSaved<T extends object>(name: string, start: T): [T, (change: Partial<T>) => void] {
  const key = `meu-dia-jogo-${name}`;
  const text = useSyncExternalStore(subscribe, () => localStorage.getItem(key), () => null);
  const value = useMemo<T>(() => {
    try { return { ...start, ...(text ? JSON.parse(text) : {}) }; } catch { return start; }
  }, [text, start]);
  return [value, (change) => {
    localStorage.setItem(key, JSON.stringify({ ...value, ...change }));
    listeners.forEach((listener) => listener());
  }];
}

export const GENIUS = { best: 0 };
export const SENHA = { best: 0, wins: 0, secret: null as number[] | null, guesses: [] as number[][], guess: [] as number[] };
export const LUZES = { level: 1, moves: 0, start: null as boolean[] | null, lights: null as boolean[] | null };
export const JOGO_2048 = { best: 0, score: 0, cells: null as number[] | null, before: null as { cells: number[]; score: number } | null };
