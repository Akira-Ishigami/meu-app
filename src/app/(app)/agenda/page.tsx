import type { Metadata } from "next";
import { AgendaView } from "@/components/agenda-view";
import { loadAgenda } from "@/lib/agenda";
import { addDays, nowLocal, weekday } from "@/lib/dates";
import { monthEnd, monthStart } from "@/lib/finance";
import { getReading } from "@/lib/queries";
import { withReading } from "@/lib/reading";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Agenda" };

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export default async function AgendaPage({ searchParams }: PageProps<"/agenda">) {
  const params = await searchParams;
  const now = nowLocal();
  const date = isDate(params.data) ? params.data : now.date;
  const view = params.visao === "semana" || params.visao === "dia" ? params.visao : "mes";
  // Semanas inteiras: a grade completa a primeira e a última do mês.
  const from = addDays(monthStart(date), -weekday(monthStart(date)));
  const to = addDays(monthEnd(date), 6 - weekday(monthEnd(date)));

  const supabase = await requireUser();
  const [agenda, reading] = await Promise.all([loadAgenda(supabase, from, to), getReading(now.date)]);
  const entries = now.date >= from && now.date <= to ? withReading(agenda, reading, now.date) : agenda;
  // A chave é o mês: atualizar a tela não fecha um formulário aberto.
  return <AgendaView key={from} entries={entries} from={from} to={to} now={now} initialDate={date} initialView={view} />;
}
