"use server";

import { createHash, randomUUID } from "node:crypto";
import { CATEGORIES, monthStart } from "@/lib/finance";
import { nowLocal } from "@/lib/dates";
import { MAX_INSTALLMENTS, shiftId } from "@/lib/installments";
import { archiveInstallments, renameInstallments, resplit, siblingsOf, writeInstallments } from "@/lib/installments-data";
import { billSchema, budgetSchema, eventSchema, expenseSchema, incomeSchema, itemSchema, listSchema, placeSchema, purchaseSchema, wishSchema } from "@/lib/schemas";
import { requireUser } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { done, fail, isId, isRepeated, saveForm, setArchived, updateRow } from "./shared";

const TABLES = ["tasks", "expenses", "incomes", "bills", "events", "places", "lists", "list_items", "wishes", "songs", "alarms", "emails"] as const;

/** Arquiva ou restaura um item. A lista de tabelas é fechada porque o nome vem do navegador. */
export async function archiveItem(table: (typeof TABLES)[number], id: string, archived: boolean): Promise<ActionResult> {
  if (!TABLES.includes(table) || !isId(id)) return { error: "Item inválido." };
  // Compra parcelada sai inteira.
  if (table === "expenses" && archived) {
    const supabase = await requireUser();
    const error = await archiveInstallments(supabase, await siblingsOf(supabase, id));
    if (error) return fail(error);
  }
  return setArchived(table, id, archived);
}

/** De 1 (à vista) até o máximo. */
const countOf = (value: unknown) => { const n = Number(value ?? 1); return Number.isInteger(n) && n >= 1 && n <= MAX_INSTALLMENTS ? n : 1; };

/** Divide um gasto já gravado. `values` é o formulário, com o valor total. */
async function split(id: string, values: Record<string, unknown>, count: number): Promise<ActionResult> {
  const parsed = expenseSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { description, amount_cents, spent_on, category, method } = parsed.data;
  if (amount_cents < count) return { error: "O valor é pequeno demais para tantas parcelas." };
  const error = await writeInstallments(await requireUser(), { id, name: description, total: amount_cents, date: spent_on, category, method }, count);
  return error ? fail(error) : done();
}

export async function saveExpense(id: string | null, form: FormData): Promise<ActionResult> {
  const values: Record<string, unknown> = Object.fromEntries(form);
  const count = id ? 1 : countOf(values.installments);
  if (count === 1) return saveForm("expenses", expenseSchema, id, values);
  const first = isId(values.new_id) ? values.new_id : randomUUID();
  const saved = await saveForm("expenses", expenseSchema, null, { ...values, new_id: first });
  return saved.error ? saved : split(first, values, count);
}

export async function saveIncome(id: string | null, form: FormData) {
  return saveForm("incomes", incomeSchema, id, Object.fromEntries(form));
}

/** Corrige um lançamento. Se era gasto e devia ser ganho (ou o contrário), ele muda de lado com o mesmo id. */
export async function saveMove(kind: "ganho" | "gasto", id: string, form: FormData): Promise<ActionResult> {
  const values = Object.fromEntries(form);
  const to = values.kind;
  if (!isId(id) || !["ganho", "gasto"].includes(kind) || (to !== "ganho" && to !== "gasto")) return { error: "Lançamento inválido." };
  const [table, schema] = to === "gasto" ? ["expenses", expenseSchema] as const : ["incomes", incomeSchema] as const;
  const data = { ...values, spent_on: values.day, received_on: values.day };
  // `was` e `at` dizem como o gasto estava quando o formulário abriu: repetir o envio dá o mesmo resultado.
  const [was, at] = [kind === "gasto" ? countOf(values.was) : 1, countOf(values.at)];
  const count = to === "gasto" ? countOf(values.installments) : 1;
  if (was > 1 && at <= was) {
    const supabase = await requireUser();
    const first = shiftId(id, 1 - at);
    if (to === "ganho") {
      const error = await archiveInstallments(supabase, await siblingsOf(supabase, id));
      if (error) return fail(error);
    } else {
      const parsed = expenseSchema.safeParse(data);
      if (!parsed.success) return { error: parsed.error.issues[0].message };
      const { description, category, method } = parsed.data;
      if (count === was) {
        // Primeiro só esta, com valor, data e foto; depois o que vale para todas.
        const saved = await saveForm(table, schema, id, data);
        if (saved.error) return saved;
      }
      const error = await (count === was ? renameInstallments : resplit)(supabase, first, description, { category, method }, count);
      return error ? fail(error) : done();
    }
  }
  if (to !== kind) {
    const parsed = schema.safeParse(data);
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    // Se já tinha mudado de lado antes, a linha existe arquivada e volta.
    const { error } = await (await requireUser()).from(table).upsert({ ...parsed.data, id, archived_at: null });
    if (error) return fail(error);
  }
  const saved = await saveForm(table, schema, id, data);
  if (saved.error) return saved;
  if (to !== kind) {
    const moved = await setArchived(kind === "gasto" ? "expenses" : "incomes", id, true);
    if (moved.error) return moved;
  }
  return count > 1 ? split(id, data, count) : saved;
}

export async function saveWish(id: string | null, form: FormData) {
  return saveForm("wishes", wishSchema, id, Object.fromEntries(form));
}

/** Marca como comprado e lança o gasto com o valor realmente pago. */
export async function buyWish(id: string, form: FormData): Promise<ActionResult> {
  const supabase = await requireUser();
  const parsed = purchaseSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { amount_cents, method, bought_on } = parsed.data;
  const { error } = await supabase.rpc("buy_wish", { p_wish: id, p_amount: amount_cents, p_method: method, p_on: bought_on });
  return error ? fail(error) : done();
}

export async function undoBuyWish(id: string): Promise<ActionResult> {
  const supabase = await requireUser();
  const { data: wish } = await supabase.from("wishes").select("expense_id").eq("id", id).maybeSingle<{ expense_id: string | null }>();
  // O gasto do desejo pode ter sido parcelado depois.
  const others = wish?.expense_id ? await siblingsOf(supabase, wish.expense_id) : [];
  const { error } = await supabase.rpc("undo_buy_wish", { p_wish: id });
  const left = error ?? (await archiveInstallments(supabase, others));
  return left ? fail(left) : done();
}

export async function saveBill(id: string | null, form: FormData) {
  return saveForm("bills", billSchema, id, Object.fromEntries(form));
}

/** `on` é o dia em que a pessoa marcou; o envio pode acontecer depois. */
export async function setBillPaid(id: string, month: string, paid: boolean, on: string = nowLocal().date): Promise<ActionResult> {
  const supabase = await requireUser();
  const { error } = await supabase.rpc("set_bill_paid", {
    p_bill: id, p_month: monthStart(month), p_paid: paid, p_on: on,
  });
  return error ? fail(error) : done();
}

export async function saveBudget(form: FormData): Promise<ActionResult> {
  const supabase = await requireUser();
  const parsed = budgetSchema.safeParse({
    income: String(form.get("income") ?? ""),
    limits: Object.fromEntries(CATEGORIES.map((c) => [c, String(form.get(c) ?? "")])),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { income, limits } = parsed.data;
  const [a, b] = await Promise.all([
    supabase.from("finance_settings").upsert({ monthly_income_cents: income }, { onConflict: "user_id" }),
    supabase.from("category_limits").upsert(
      CATEGORIES.map((category) => ({ category, limit_cents: limits[category] })),
      { onConflict: "user_id,category" },
    ),
  ]);
  const error = a.error ?? b.error;
  return error ? fail(error) : done();
}

export async function saveEvent(id: string | null, form: FormData) {
  return saveForm("events", eventSchema, id, Object.fromEntries(form));
}

export async function savePlace(id: string | null, form: FormData) {
  return saveForm("places", placeSchema, id, Object.fromEntries(form));
}

export async function saveList(id: string | null, form: FormData) {
  return saveForm("lists", listSchema, id, Object.fromEntries(form));
}

/** Sempre o mesmo id para o mesmo item do mesmo envio. */
const childId = (base: string, i: number) =>
  createHash("sha256").update(`${base}:${i}`).digest("hex").slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

/** Aceita vários itens de uma vez, um por linha ou separados por vírgula. */
export async function addListItems(listId: string, text: string, newId?: string): Promise<ActionResult> {
  const supabase = await requireUser();
  const items = text.split(/[\n,]/).map((t) => t.trim().slice(0, 200)).filter(Boolean).slice(0, 100);
  if (!items.length) return { error: "Escreva pelo menos um item." };
  const { error } = await supabase.from("list_items").insert(items.map((t, i) => ({ list_id: listId, text: t, ...(isId(newId) && { id: childId(newId, i) }) })));
  if (newId && isRepeated(error)) return done();
  return error ? fail(error) : done();
}

export async function saveItem(id: string, form: FormData): Promise<ActionResult> {
  const parsed = itemSchema.safeParse(Object.fromEntries(form));
  return parsed.success ? updateRow("list_items", id, parsed.data) : { error: parsed.error.issues[0].message };
}

export async function setItemDone(id: string, isDone: boolean) {
  return updateRow("list_items", id, { done_at: isDone ? new Date().toISOString() : null });
}

/** Desmarca tudo, para usar a mesma lista de novo. */
export async function resetList(listId: string): Promise<ActionResult> {
  const supabase = await requireUser();
  const { error } = await supabase.from("list_items").update({ done_at: null }).eq("list_id", listId);
  return error ? fail(error) : done();
}

export async function clearChat(): Promise<ActionResult> {
  const supabase = await requireUser();
  const { error } = await supabase.from("chat_messages").update({ archived_at: new Date().toISOString() }).is("archived_at", null);
  return error ? fail(error) : done();
}
