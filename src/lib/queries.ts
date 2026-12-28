import { loadReading } from "./reading";
import { requireUser } from "./supabase/server";
import type { Priority, Task } from "./types";

export type { ReadingState } from "./reading";

export const getReading = async (today: string) => loadReading(await requireUser(), today);

const PRIORITY_ORDER: Record<Priority, number> = { alta: 0, media: 1, baixa: 2 };

/** Prazo mais próximo primeiro; sem prazo no fim; empate pela prioridade. */
export const byDue = (a: Task, b: Task) =>
  (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") ||
  (a.due_time ?? "99").localeCompare(b.due_time ?? "99") ||
  PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
