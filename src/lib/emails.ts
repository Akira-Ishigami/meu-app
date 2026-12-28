import type { SupabaseClient } from "@supabase/supabase-js";
import { unwrap } from "./supabase/unwrap";

export const EMAIL_KINDS = ["faculdade", "linkedin", "outros", "jogos_oferta", "jogos_compra"] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];
export type Email = {
  id: string; message_id: string; category: EmailKind; sender: string; title: string; summary: string;
  received_on: string; due_date: string | null; important: boolean;
};

/** O que cada aba mostra, já na ordem de prioridade. */
export const EMAIL_TABS = {
  principais: { label: "Principais", groups: [["faculdade", "Faculdade"], ["linkedin", "LinkedIn"], ["outros", "Outros"]] },
  jogos: { label: "Jogos", groups: [["jogos_oferta", "Ofertas"], ["jogos_compra", "Compras"]] },
} as const satisfies Record<string, { label: string; groups: readonly (readonly [EmailKind, string])[] }>;
export type EmailTab = keyof typeof EMAIL_TABS;

export const gmailUrl = (messageId: string) => `https://mail.google.com/mail/u/0/#all/${messageId}`;
export const isPast = (email: Pick<Email, "due_date">, today: string) => email.due_date !== null && email.due_date < today;

/** Compras são guardadas como "R$ 75,90 em Valorant": separa o valor do resto. */
export function purchase(title: string): { cents: number | null; what: string } {
  const found = title.match(/R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{2}))?/);
  if (!found) return { cents: null, what: title };
  const what = title.replace(found[0], "").replace(/^[\s,:-]*(?:(?:em|no|na|de)\s)?|(?:\s(?:em|por|de))?[\s,:-]*$/g, "");
  return { cents: Number(found[1].replaceAll(".", "")) * 100 + Number(found[2] ?? 0), what: what ? what[0].toUpperCase() + what.slice(1) : title };
}

/** Importantes primeiro, depois o prazo mais próximo, depois o mais recente. Prazo vencido vai para o fim. */
export const sortEmails = <T extends Email>(emails: T[], today: string): T[] => {
  const key = (e: T) => [isPast(e, today) ? 1 : 0, e.important ? 0 : 1, e.due_date ?? "9999"].join(" ");
  return [...emails].sort((a, b) => key(a).localeCompare(key(b)) || b.received_on.localeCompare(a.received_on));
};

export async function loadEmails(supabase: SupabaseClient, seen = false): Promise<Email[]> {
  const query = supabase.from("emails").select("id, message_id, category, sender, title, summary, received_on, due_date, important");
  return unwrap(await (seen ? query.not("archived_at", "is", null) : query.is("archived_at", null))
    .order("received_on", { ascending: false }).limit(200).returns<Email[]>()) ?? [];
}

/** O e-mail que merece aparecer na tela Hoje: importante e com prazo aberto, o mais próximo. */
export const urgentEmail = (emails: Email[], today: string): Email | undefined =>
  sortEmails(emails.filter((e) => e.important && e.due_date && !isPast(e, today)), today)[0];
