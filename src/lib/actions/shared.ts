import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { parsePhoto, savePhoto } from "@/lib/photos";
import type { ActionResult } from "@/lib/types";

const SAVE_ERROR = "Não foi possível salvar. Tente de novo.";

export type Table =
  | "expenses" | "incomes" | "bills" | "events" | "places" | "lists" | "list_items" | "chat_messages"
  | "passkeys" | "tasks" | "notes" | "reminders" | "reading_plans" | "reading_plan_days" | "wishes" | "songs" | "alarms" | "emails";

export const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
export const isRepeated = (error: { code?: string; message: string } | null) => error?.code === "23505" && error.message.includes("_pkey");

export function fail(error: { message: string }, message = SAVE_ERROR): ActionResult {
  console.error("[supabase]", error.message);
  return { error: message };
}

export function done(): ActionResult {
  revalidatePath("/", "layout");
  return {};
}

/** Valida o formulário e cria (sem id) ou edita (com id) uma linha. */
export async function saveForm(
  table: Table,
  schema: z.ZodType<Record<string, unknown>>,
  id: string | null,
  values: Record<string, unknown>,
): Promise<ActionResult> {
  const supabase = await requireUser();
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  let data = parsed.data;
  // Campo "photo" do formulário: vazio mantém a foto atual.
  if (values.photo) {
    const photo = parsePhoto(values.photo);
    if (!photo) return { error: "Não foi possível usar esta foto. Tente outra." };
    data = { ...data, photo_id: await savePhoto(supabase, photo) };
  }
  if (id) return updateRow(table, id, data);
  const newId = isId(values.new_id) ? values.new_id : undefined;
  const { error } = await supabase.from(table).insert({ ...data, ...(newId && { id: newId }) });
  // O mesmo envio repetido depois de uma queda de conexão já tinha chegado.
  if (newId && isRepeated(error)) return done();
  return error ? fail(error) : done();
}

export async function updateRow(
  table: Table,
  id: string,
  values: Record<string, unknown>,
): Promise<ActionResult> {
  const supabase = await requireUser();
  const { data, error } = await supabase.from(table).update(values).eq("id", id).select("id");
  if (error) return fail(error);
  return data.length ? done() : { error: "Item não encontrado." };
}

export const setArchived = (table: Table, id: string, archived: boolean) =>
  updateRow(table, id, { archived_at: archived ? new Date().toISOString() : null });
