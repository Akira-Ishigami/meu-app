"use server";

import { nowLocal } from "@/lib/dates";
import { ALARM_START, nextDate } from "@/lib/ring";
import { alarmSchema, notifySchema, sleepSchema } from "@/lib/schemas";
import { requireUser, unwrap } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { done, fail, isId, saveForm, updateRow } from "./shared";

const RINGING = ["tasks", "reminders", "events"] as const;

export async function saveAlarm(id: string | null, form: FormData): Promise<ActionResult> {
  const weekdays = form.getAll("weekdays");
  const time = String(form.get("time") ?? "");
  return saveForm("alarms", alarmSchema, id, {
    ...Object.fromEntries(form), weekdays, once_on: weekdays.length || !time ? null : nextDate(time, nowLocal()),
  });
}

/** Liga o despertador pronto de acordar ou de dormir com um toque. */
export async function startAlarm(kind: "acordar" | "dormir", active: boolean): Promise<ActionResult> {
  if (!active || !["acordar", "dormir"].includes(kind)) return {};
  const supabase = await requireUser();
  const known = unwrap(await supabase.from("alarms").select("id").eq("kind", kind).is("archived_at", null).limit(1));
  if (known?.length) return done();
  const { error } = await supabase.from("alarms").insert({ kind, ...ALARM_START[kind] });
  return error ? fail(error) : done();
}

export async function setAlarmActive(id: string, active: boolean): Promise<ActionResult> {
  if (!isId(id)) return { error: "Item não encontrado." };
  const supabase = await requireUser();
  const row = unwrap(await supabase.from("alarms").select("time, weekdays").eq("id", id).maybeSingle<{ time: string; weekdays: number[] }>());
  if (!row) return { error: "Item não encontrado." };
  // O de uma vez só volta a valer para a próxima vez que der a hora.
  return updateRow("alarms", id, { active, ...(active && !row.weekdays.length && { once_on: nextDate(row.time, nowLocal()) }) });
}

/** Faz uma tarefa, lembrete ou compromisso tocar como despertador. */
export async function setRings(table: (typeof RINGING)[number], id: string, rings: boolean): Promise<ActionResult> {
  return RINGING.includes(table) ? updateRow(table, id, { rings }) : { error: "Item inválido." };
}

export async function saveNotify(form: FormData): Promise<ActionResult> {
  const supabase = await requireUser();
  const parsed = notifySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase.from("notify_settings").upsert(parsed.data, { onConflict: "user_id" });
  return error ? fail(error) : done();
}

/** Guarda a hora de dormir e a de acordar nos dois despertadores e, se pedido, cala os avisos nesse intervalo. */
export async function saveSleep(form: FormData): Promise<ActionResult> {
  const parsed = sleepSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { dormir, acordar, quiet } = parsed.data;
  const supabase = await requireUser();
  for (const [kind, time] of [["dormir", dormir], ["acordar", acordar]] as const) {
    const known = unwrap(await supabase.from("alarms").select("id, weekdays").eq("kind", kind).is("archived_at", null).order("time").limit(1).returns<{ id: string; weekdays: number[] }[]>())?.[0];
    const { error } = known
      ? await supabase.from("alarms").update({ time, active: true, ...(!known.weekdays.length && { once_on: nextDate(time, nowLocal()) }) }).eq("id", known.id)
      : await supabase.from("alarms").insert({ kind, ...ALARM_START[kind], time });
    if (error) return fail(error);
  }
  const { error } = await supabase.from("notify_settings").upsert({ quiet_from: quiet ? dormir : null, quiet_to: quiet ? acordar : null }, { onConflict: "user_id" });
  return error ? fail(error) : done();
}
