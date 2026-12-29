"use server";

import { z } from "zod";
import { buildPlan, PLANS, type PlanKey } from "@/lib/bible";
import { hhmm, nowLocal } from "@/lib/dates";
import { markRead } from "@/lib/reading";
import { ROUTINE } from "@/lib/routine";
import { requireUser } from "@/lib/supabase/server";
import { normalizeSearch } from "@/lib/text";
import type { ActionResult } from "@/lib/types";
import { isWater } from "@/lib/water";
import { done, fail, setArchived } from "./shared";
import { saveWater } from "./water";

const planSchema = z.object({
  plan: z.enum(Object.keys(PLANS) as [PlanKey, ...PlanKey[]]),
  start_date: z.iso.date("Data inválida."),
});

export async function createPlan(form: FormData): Promise<ActionResult> {
  const supabase = await requireUser();
  const parsed = planSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { data: plan, error } = await supabase
    .from("reading_plans")
    .insert({ name: PLANS[parsed.data.plan].name, start_date: parsed.data.start_date })
    .select("id")
    .single();
  if (error?.code === "23505") return { error: "Já existe um plano em uso. Arquive o atual antes." };
  if (error) return fail(error);

  const { error: daysError } = await supabase.from("reading_plan_days").insert(
    buildPlan(parsed.data.plan).map((passages, i) => ({ plan_id: plan.id, day_number: i + 1, passages })),
  );
  if (daysError) {
    // Não deixa um plano vazio ocupando a vaga do plano ativo.
    await setArchived("reading_plans", plan.id, true);
    return fail(daysError);
  }
  return done();
}

export async function setDayRead(id: string, read: boolean): Promise<ActionResult> {
  const supabase = await requireUser();
  try {
    return (await markRead(supabase, id, read)) ? done() : { error: "Item não encontrado." };
  } catch (error) {
    return fail(error as Error);
  }
}

/** Hora do lembrete da leitura do dia, escolhida na Bíblia. Fica um só lembrete diário de leitura. */
export async function saveReadingTime(form: FormData): Promise<ActionResult> {
  const time = String(form.get("time") ?? "");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { error: "Informe um horário válido." };
  const supabase = await requireUser();
  const [plan, old] = await Promise.all([
    supabase.from("reading_plans").select("id").is("archived_at", null).maybeSingle(),
    supabase.from("reminders").select("id").is("archived_at", null).eq("kind", "leitura_biblica").eq("frequency", "diaria").order("created_at"),
  ]);
  const error = plan.error ?? old.error;
  if (error) return fail(error);
  if (!plan.data) return { error: "Escolha um plano de leitura antes." };
  const values = { time, active: form.has("active"), reading_plan_id: plan.data.id };
  const [first, ...extra] = old.data!;
  const { error: problem } = first
    ? await supabase.from("reminders").update(values).eq("id", first.id)
    : await supabase.from("reminders").insert({ ...values, title: "Leitura bíblica", kind: "leitura_biblica", frequency: "diaria", start_date: nowLocal().date });
  if (problem) return fail(problem);
  if (extra.length) {
    const { error: left } = await supabase.from("reminders").update({ archived_at: new Date().toISOString() }).in("id", extra.map((r) => r.id));
    if (left) return fail(left);
  }
  return done();
}

/** Liga de uma vez as refeições e a água, nos horários prontos. O que já existe fica como está. */
export async function startRoutine(): Promise<ActionResult> {
  const supabase = await requireUser();
  const { data, error } = await supabase.from("reminders").select("title").is("archived_at", null).eq("frequency", "diaria");
  if (error) return fail(error);
  const known = new Set(data.map((r) => normalizeSearch(r.title)));
  const rows = ROUTINE.filter((r) => !r.reading && !known.has(normalizeSearch(r.title)))
    .map((r) => ({ title: r.title, time: r.time, frequency: "diaria", start_date: nowLocal().date }));
  if (rows.length) {
    const { error: problem } = await supabase.from("reminders").insert(rows);
    if (problem) return fail(problem);
  }
  return data.some((r) => isWater(r.title)) ? done() : saveWater();
}

/** Cria os lembretes marcados na rotina. Os que já existem com mesmo nome e horário são pulados. */
export async function saveRoutine(form: FormData): Promise<ActionResult> {
  const supabase = await requireUser();
  const today = nowLocal().date;
  const chosen = ROUTINE.map((r, i) => ({ ...r, on: form.has(`on-${i}`), time: String(form.get(`time-${i}`) ?? "") })).filter((r) => r.on);
  if (!chosen.length) return { error: "Marque pelo menos um lembrete." };
  if (chosen.some((r) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))) return { error: "Informe um horário válido." };

  const plans = () => supabase.from("reading_plans").select("id").is("archived_at", null).maybeSingle();
  let { data: plan } = await plans();
  if (!plan && chosen.some((r) => r.reading)) {
    const created = await createPlan(form);
    if (created.error) return created;
    plan = (await plans()).data;
  }

  const { data: existing, error } = await supabase.from("reminders").select("title, time").is("archived_at", null).eq("frequency", "diaria");
  if (error) return fail(error);
  const known = new Set(existing.map((r) => normalizeSearch(r.title) + hhmm(r.time)));
  const rows = chosen.filter((r) => !known.has(normalizeSearch(r.title) + r.time)).map((r) => ({
    title: r.title, time: r.time, frequency: "diaria", start_date: today,
    kind: r.reading ? "leitura_biblica" : "geral", reading_plan_id: r.reading ? plan?.id ?? null : null,
  }));
  if (!rows.length) return { error: "Esses lembretes já existem." };
  const { error: insertError } = await supabase.from("reminders").insert(rows);
  return insertError ? fail(insertError) : done();
}

export async function archivePlan(id: string, archived: boolean): Promise<ActionResult> {
  const result = await setArchived("reading_plans", id, archived);
  return result.error && !archived
    ? { error: "Não foi possível restaurar. Se há outro plano em uso, arquive-o antes." }
    : result;
}
