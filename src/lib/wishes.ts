import type { SupabaseClient } from "@supabase/supabase-js";
import type { Category } from "./finance";
import { formatMoney } from "./money";
import { unwrap } from "./supabase/unwrap";
import type { Priority } from "./types";

export type Wish = {
  id: string;
  name: string;
  price_cents: number | null;
  category: Category;
  priority: Priority;
  link: string;
  photo_id: string | null;
  bought_at: string | null;
  created_at: string;
  expense: { amount_cents: number; spent_on: string } | null;
};

const ORDER: Record<Priority, number> = { alta: 0, media: 1, baixa: 2 };

/** O que ainda quer, do mais desejado e barato ao menos; e o que já comprou, do mais recente ao mais antigo. */
export async function loadWishes(supabase: SupabaseClient) {
  const all = unwrap(await supabase.from("wishes")
    .select("id, name, price_cents, category, priority, link, photo_id, bought_at, created_at, expense:expenses(amount_cents, spent_on)")
    .is("archived_at", null).order("created_at").limit(1000).returns<Wish[]>()) ?? [];
  return {
    wanted: all.filter((w) => !w.bought_at)
      .sort((a, b) => ORDER[a.priority] - ORDER[b.priority] || (a.price_cents ?? Infinity) - (b.price_cents ?? Infinity) || 0),
    bought: all.filter((w) => w.bought_at).sort((a, b) => b.bought_at!.localeCompare(a.bought_at!)),
  };
}

export const wishTotal = (wishes: Wish[]) => wishes.reduce((n, w) => n + (w.price_cents ?? 0), 0);

/** Quantos meses guardando o que sobra para comprar. Nulo quando já cabe ou quando a conta não faz sentido. */
export function monthsToBuy(price: number | null, available: number | null): number | null {
  if (price === null || available === null || available <= 0 || price <= available) return null;
  const months = Math.ceil(price / available);
  return months <= 60 ? months : null;
}

/** Compara um desejo, sozinho, com o que deve sobrar no mês. Sem preço ou sem renda, não opina. */
export function fitText(price: number | null, available: number | null): { ok: boolean; text: string } | null {
  if (price === null || available === null) return null;
  const left = available - price;
  return left >= 0
    ? { ok: true, text: `Cabe neste mês. Ainda sobrariam ${formatMoney(left)}.` }
    : { ok: false, text: `Não cabe neste mês. Faltam ${formatMoney(-left)}.` };
}
