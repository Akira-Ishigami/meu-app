"use server";

import { z } from "zod";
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
    { reminder_id: id, occurrence_on: date, completed_at: isDone ? new Date().toISOString() : null },
    { onConflict: "reminder_id,occurrence_on" },
  );
  return error ? fail(error) : done();
}
