import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { nowLocal } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { focusNotice, readNotice, readPayment } from "@/lib/notices";
import { supabaseEnv } from "@/lib/supabase/env";

const reply = (resultado: string, mensagem: string, status = 200) =>
  NextResponse.json({ resultado, mensagem }, { status, headers: { "Cache-Control": "no-store" } });

/** Recebe do app Atalhos do iPhone o texto de um aviso (texto) ou um pagamento por aproximação (loja e valor). */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const field = (name: string, max: number) => (["string", "number"].includes(typeof body?.[name]) ? String(body![name]).trim().slice(0, max) : "");
  const key = field("chave", 200);
  const text = [field("titulo", 300), field("texto", 40_000)].filter(Boolean).join("\n");
  const [store, amount] = [field("loja", 200), field("valor", 50)];
  if (!key) return reply("erro", "Falta a chave.", 401);
  if (!text && !amount) return reply("erro", "O aviso chegou sem texto. Confira se as pré-visualizações do app do banco estão ligadas.", 400);

  const r = text ? readNotice(text) : readPayment(store, amount);
  const { url, key: publishable, db } = supabaseEnv();
  const { data, error } = await createClient(url, publishable, { db, auth: { persistSession: false, autoRefreshToken: false } }).rpc("capture_notice", {
    p_key: key, p_app: field("app", 100) || (text ? "" : "Carteira"),
    // Aviso ignorado pode ter código de acesso ou assunto pessoal: o texto não é guardado.
    p_raw: r.status === "ignorado" ? "" : focusNotice(text) || `${store}, ${amount}`,
    p_status: r.status, p_reason: r.reason, p_kind: r.kind, p_description: r.description, p_amount: r.amount_cents,
    p_category: r.category, p_method: r.method, p_on: nowLocal().date,
  });
  if (error?.code === "28000") return reply("erro", "Chave inválida. Gere outra no app.", 401);
  if (error) {
    console.error("[captura]", error.code, error.message);
    return reply("erro", "Não foi possível guardar o aviso.", 503);
  }
  const { status, reason } = data[0] as { status: string; reason: string };
  if (status === "lancado") return reply(status, `${r.kind === "gasto" ? "Gasto" : "Ganho"} lançado: ${r.description}, ${formatMoney(r.amount_cents!)}`);
  if (status === "conferir") return reply(status, `Confira no app: ${r.description}, ${formatMoney(r.amount_cents!)}. ${reason}`);
  return reply(status, reason);
}
