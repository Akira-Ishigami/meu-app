"use server";

import { z } from "zod";
import { addDays, hhmm, nowLocal } from "@/lib/dates";
import { requireUser } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { cupDetails, CUPS, goalFor, isWater, WATER, WATER_DEFAULT, waterTimes } from "@/lib/water";
import { done, fail } from "./shared";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Informe um horário válido.");
const schema = z.object({
  wake: time, sleep: time,
  weight: z.union([z.literal(""), z.coerce.number().min(30, "Confira o peso.").max(250, "Confira o peso.")]),
  goal: z.coerce.number().int().min(1000, "A meta mínima é 1 litro.").max(4000, "A meta máxima é 4 litros."),
  cup: z.coerce.number().refine((n) => CUPS.includes(n), "Escolha o tamanho do copo."),
});

/** Sem formulário, usa os horários prontos. Troca os lembretes de água pelos horários novos. Os que continuam no mesmo horário ficam, com o que já foi marcado. */
export async function saveWater(form?: FormData): Promise<ActionResult> {
  const supabase = await requireUser();
  const parsed = schema.safeParse(form ? Object.fromEntries(form) : { ...WATER_DEFAULT, weight: "" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { wake, sleep, weight, cup } = parsed.data;
  const times = waterTimes({ wake, sleep, cup, goal: weight ? goalFor(weight) : parsed.data.goal });
  if (!times) return { error: "Os copos ficariam perto demais um do outro. Escolha um copo maior." };

  const { data, error } = await supabase.from("reminders").select("id, title, time, details").is("archived_at", null).eq("frequency", "diaria");
  if (error) return fail(error);
  const current = data.filter((r) => isWater(r.title));
  const kept = current.filter((r, i) => times.includes(hhmm(r.time)) && current.findIndex((o) => hhmm(o.time) === hhmm(r.time)) === i);
  const old = current.filter((r) => !kept.includes(r));
  const now = nowLocal();
  const rows = times.filter((t) => !kept.some((r) => hhmm(r.time) === t)).map((t) => ({
    // O horário que já passou hoje começa amanhã, para não nascer atrasado.
    title: WATER, details: cupDetails(cup), time: t, frequency: "diaria", start_date: t < now.time ? addDays(now.date, 1) : now.date,
  }));
  const steps = [
    ...(rows.length ? [supabase.from("reminders").insert(rows)] : []),
    ...(kept.length ? [supabase.from("reminders").update({ details: cupDetails(cup), active: true }).in("id", kept.map((r) => r.id))] : []),
    ...(old.length ? [supabase.from("reminders").update({ archived_at: new Date().toISOString() }).in("id", old.map((r) => r.id))] : []),
  ];
  // Um de cada vez: se cair no meio, os antigos ainda estão lá e salvar de novo resolve.
  for (const step of steps) {
    const { error: problem } = await step;
    if (problem) return fail(problem);
  }
  return done();
}
