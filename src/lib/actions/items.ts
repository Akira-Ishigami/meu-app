"use server";

import { z } from "zod";
import type { Answer, Asked } from "@/lib/answers";
import { addDays } from "@/lib/dates";
import { parsePhoto, savePhoto } from "@/lib/photos";
import { noteSchema, reminderSchema, taskSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { done, fail, isId, saveForm, setArchived, updateRow } from "./shared";

export async function saveTask(id: string | null, form: FormData) {
  return saveForm("tasks", taskSchema, id, Object.fromEntries(form));
}

/** A tarefa nasce com o id do e-mail: tocar duas vezes, ou reenviar depois, não cria outra. */
export async function emailToTask(id: string): Promise<ActionResult> {
  const supabase = await requireUser();
  const { data: email, error } = await supabase.from("emails").select("title, summary, due_date, important").eq("id", id).maybeSingle();
  if (error) return fail(error);
  if (!email) return { error: "E-mail não encontrado." };
  return saveForm("tasks", taskSchema, null, {
    title: email.title, description: email.summary, priority: email.important ? "alta" : "media", status: "pendente", due_date: email.due_date, new_id: id,
  });
}

export async function setTaskDone(id: string, isDone: boolean) {
  return updateRow("tasks", id, { status: isDone ? "concluida" : "pendente" });
}

export async function postponeTask(id: string, date: string): Promise<ActionResult> {
  return z.iso.date().safeParse(date).success ? updateRow("tasks", id, { due_date: date }) : { error: "Data inválida." };
}

export async function archiveTask(id: string, archived: boolean) {
  return setArchived("tasks", id, archived);
}

/** Usada pelo salvamento automático. O id de uma folha nova nasce no aparelho, para o reenvio não criar outra. */
export async function saveNote(
  id: string,
  note: { title: string; content: string; tags: string; photo?: string; create?: boolean },
): Promise<ActionResult & { photoId?: string }> {
  const supabase = await requireUser();
  const parsed = noteSchema.safeParse(note);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const photo = note.photo ? parsePhoto(note.photo) : null;
  if (note.photo && !photo) return { error: "Não foi possível usar esta foto. Tente outra." };
  const values = { ...parsed.data, ...(photo && { photo_id: await savePhoto(supabase, photo) }) };
  if (!isId(id)) return { error: "Anotação não encontrada." };
  let { data, error } = await supabase.from("notes").update(values).eq("id", id).select("photo_id").maybeSingle();
  if (!data && !error && note.create)
    ({ data, error } = await supabase.from("notes").insert({ ...values, id }).select("photo_id").maybeSingle());
  if (error) return fail(error);
  if (!data) return { error: "Anotação não encontrada." };
  done();
  return { photoId: data.photo_id ?? undefined };
}

/** Captura rápida da tela Hoje: vira tarefa sem prazo, para organizar depois. */
export async function quickCapture(text: string, newId?: string) {
  return saveForm("tasks", taskSchema, null, { title: text, description: "", priority: "media", status: "pendente", new_id: newId });
}

export async function archiveNote(id: string, archived: boolean) {
  return setArchived("notes", id, archived);
}

export async function saveReminder(id: string | null, form: FormData) {
  return saveForm("reminders", reminderSchema, id, {
    ...Object.fromEntries(form),
    weekdays: form.getAll("weekdays"),
  });
}

export async function setReminderActive(id: string, active: boolean) {
  return updateRow("reminders", id, { active });
}

export async function archiveReminder(id: string, archived: boolean) {
  return setArchived("reminders", id, archived);
}

export async function setReminderDone(id: string, date: string, isDone: boolean): Promise<ActionResult> {
  const supabase = await requireUser();
  const { error } = await supabase.from("reminder_completions").upsert(
    { reminder_id: id, occurrence_on: date, completed_at: isDone ? new Date().toISOString() : null, answer: null },
    { onConflict: "reminder_id,occurrence_on" },
  );
  return error ? fail(error) : done();
}

/** "Já fez?" respondido com "Esqueci" ou "Não vou fazer". null desfaz. Repetir dá o mesmo resultado. */
export async function answerEntry(kind: Asked["kind"], id: string, date: string, answer: Answer | null): Promise<ActionResult> {
  if (!isId(id) || !z.iso.date().safeParse(date).success || !["esqueci", "nao", null].includes(answer)) return { error: "Resposta inválida." };
  const supabase = await requireUser();
  if (kind === "tarefa") {
    if (answer === "nao") return setArchived("tasks", id, true);
    const { data: task, error } = await supabase.from("tasks").select("due_date, forgot, archived_at").eq("id", id).maybeSingle<{ due_date: string | null; forgot: number; archived_at: string | null }>();
    if (error) return fail(error);
    if (!task) return { error: "Item não encontrado." };
    if (!answer && task.archived_at) return setArchived("tasks", id, false);
    const next = addDays(date, 1);
    if (answer) return task.due_date && task.due_date > date ? done() : updateRow("tasks", id, { due_date: next, forgot: task.forgot + 1 });
    return task.due_date === next ? updateRow("tasks", id, { due_date: date, forgot: Math.max(0, task.forgot - 1) }) : done();
  }
  let reminders = [id];
  if (kind === "leitura") {
    // A leitura continua no plano; só o lembrete de hoje para de cobrar.
    const { data: day, error } = await supabase.from("reading_plan_days").select("plan_id").eq("id", id).maybeSingle<{ plan_id: string }>();
    if (error) return fail(error);
    if (!day) return { error: "Item não encontrado." };
    const { data, error: problem } = await supabase.from("reminders").select("id").eq("reading_plan_id", day.plan_id).eq("active", true).is("archived_at", null);
    if (problem) return fail(problem);
    reminders = data.map((r) => r.id);
  }
  if (!reminders.length) return done();
  const { error } = await supabase.from("reminder_completions").upsert(
    reminders.map((r) => ({ reminder_id: r, occurrence_on: date, completed_at: null, answer })), { onConflict: "reminder_id,occurrence_on" });
  return error ? fail(error) : done();
}
