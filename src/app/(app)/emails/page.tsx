import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/actions";
import { CopyText } from "@/components/copy-text";
import { PageHeader } from "@/components/ui";
import { EyeButton, Secret } from "@/components/year-income";
import { claudeStatus } from "@/lib/claude-account";
import { diffDays, formatDayMonth, formatRelative, nowLocal } from "@/lib/dates";
import { EMAIL_TABS, gmailUrl, isPast, loadEmails, purchase, sortEmails, urgentEmail, type Email, type EmailKind, type EmailTab } from "@/lib/emails";
import { formatMoney } from "@/lib/money";
import { act } from "@/lib/offline/act";
import { requireUser, unwrap } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "E-mails" };

const LOOK: Record<EmailKind, { mark: string; color: string; empty?: string }> = {
  faculdade: { mark: "F", color: "bg-accent text-ground", empty: "Nada novo da faculdade." },
  linkedin: { mark: "in", color: "bg-kind-event text-white", empty: "Nada novo do LinkedIn." },
  outros: { mark: "@", color: "bg-raised text-ink" },
  jogos_oferta: { mark: "%", color: "bg-kind-birthday text-ground", empty: "Nenhuma oferta guardada." },
  jogos_compra: { mark: "R$", color: "bg-kind-bill text-ground", empty: "Nenhuma compra encontrada nos seus e-mails." },
};
const daysLeft = (due: string, today: string) => { const n = diffDays(today, due); return n === 0 ? "Acaba hoje" : n === 1 ? "Acaba amanhã" : `Faltam ${n} dias`; };

function Buttons({ email, today, seen, tasked }: { email: Email; today: string; seen: boolean; tasked: boolean }) {
  return (
    <div className="-ml-3 flex flex-wrap items-center">
      <a href={gmailUrl(email.message_id)} target="_blank" rel="noopener noreferrer" className="btn btn-quiet px-3 text-sm">Abrir no Gmail</a>
      {!seen && !isPast(email, today) && email.category !== "jogos_compra" && (tasked ? <Link href="/tarefas" className="btn btn-quiet px-3 text-sm">Está nas tarefas</Link>
        : <ActionButton action={act("emailToTask", email.id)}>Virar tarefa</ActionButton>)}
      <ActionButton action={act("archiveItem", "emails", email.id, !seen)}>{seen ? "Voltar" : "Já vi"}</ActionButton>
    </div>
  );
}

/** Uma linha por e-mail. O resumo e os botões aparecem ao tocar. */
function EmailRow(props: { email: Email; today: string; seen: boolean; tasked: boolean }) {
  const { email, today } = props;
  const past = isPast(email, today);
  const { cents, what } = email.category === "jogos_compra" ? purchase(email.title) : { cents: null, what: email.title };
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-15 list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block leading-snug break-words">{what}</span>
            <span className="block text-sm text-soft">{email.sender && `${email.sender}, `}{formatRelative(email.received_on, today).toLowerCase()}</span>
            {email.due_date && <span className={`block text-sm ${past ? "text-soft" : "text-accent"}`}>{past ? "Prazo acabou" : daysLeft(email.due_date, today)}</span>}
          </span>
          {cents !== null && <span className="shrink-0 tabular-nums"><Secret>{formatMoney(cents)}</Secret></span>}
          <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-soft transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
        </summary>
        <div className="pb-2">
          {email.summary && <p className="mb-1 break-words whitespace-pre-line text-soft">{email.summary}</p>}
          <Buttons {...props} />
        </div>
      </details>
    </li>
  );
}

export default async function EmailsPage({ searchParams }: PageProps<"/emails">) {
  const { aba, vistos } = await searchParams;
  const tab: EmailTab = aba === "jogos" ? "jogos" : "principais";
  const seen = vistos === "1";
  const today = nowLocal().date;
  const supabase = await requireUser();
  const [all, { seenAt }] = await Promise.all([loadEmails(supabase, seen), claudeStatus(supabase)]);
  const emails = sortEmails(all, today);
  // A tarefa criada de um e-mail usa o mesmo id dele.
  const tasks = emails.length ? unwrap(await supabase.from("tasks").select("id").in("id", emails.map((e) => e.id)).returns<{ id: string }[]>()) ?? [] : [];
  const tasked = new Set(tasks.map((t) => t.id));
  const urgent = seen || tab === "jogos" ? undefined : urgentEmail(emails, today);
  const count = (key: EmailTab) => emails.filter((e) => EMAIL_TABS[key].groups.some(([kind]) => kind === e.category)).length;
  const groups = EMAIL_TABS[tab].groups.map(([kind, label]) => ({ kind, label, items: emails.filter((e) => e.category === kind && e !== urgent) }));
  const paid = tab === "jogos" ? emails.filter((e) => e.category === "jogos_compra").map((e) => ({ day: e.received_on, cents: purchase(e.title).cents ?? 0 })) : [];
  const spent = paid.reduce((n, p) => n + p.cents, 0);
  const since = paid.map((p) => p.day).sort()[0];

  return (
    <>
      <PageHeader title={seen ? "Já vistos" : "E-mails"} />
      <nav aria-label="E-mails" className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
        {(Object.keys(EMAIL_TABS) as EmailTab[]).map((key) => (
          <Link key={key} href={{ pathname: "/emails", query: { ...(key === "jogos" && { aba: key }), ...(seen && { vistos: "1" }) } }} aria-current={key === tab ? "page" : undefined}
            className={`press inline-flex min-h-11 items-center justify-center gap-2 rounded-lg ${key === tab ? "bg-raised font-medium text-ink" : "text-soft hover:text-ink"}`}>
            {EMAIL_TABS[key].label}{count(key) > 0 && <span className="text-sm text-soft tabular-nums">{count(key)}</span>}
          </Link>
        ))}
      </nav>

      {urgent && (
        <section className="mt-5 rounded-2xl border border-accent-dim bg-surface p-5">
          <p className="font-display text-3xl font-semibold tracking-tight text-accent">{daysLeft(urgent.due_date!, today)}</p>
          <h2 className="mt-2 text-xl leading-snug font-medium break-words">{urgent.title}</h2>
          <p className="mt-1 text-soft">{urgent.sender && `${urgent.sender}, `}até {formatDayMonth(urgent.due_date!)}</p>
          {urgent.summary && <p className="mt-3 break-words whitespace-pre-line">{urgent.summary}</p>}
          <div className="mt-2"><Buttons email={urgent} today={today} seen={false} tasked={tasked.has(urgent.id)} /></div>
        </section>
      )}

      {spent > 0 && (
        <section className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-surface p-5">
          <div className="min-w-0">
            <h2 className="text-soft">Gasto com jogos</h2>
            <p className="mt-1 font-display text-3xl font-semibold tracking-tight tabular-nums"><Secret>{formatMoney(spent)}</Secret></p>
            <p className="mt-1 text-sm text-soft">{paid.length} {paid.length === 1 ? "compra" : "compras"} desde {formatDayMonth(since)}</p>
          </div>
          <EyeButton />
        </section>
      )}

      {groups.filter((g) => g.items.length > 0 || (!seen && LOOK[g.kind].empty && urgent?.category !== g.kind)).map(({ kind, label, items }) => (
        <section key={kind} className="mt-4 rounded-2xl bg-surface px-4 pt-4 pb-1">
          <div className="mb-1 flex items-center gap-3">
            <span aria-hidden className={`grid size-9 place-items-center rounded-xl font-display font-semibold ${LOOK[kind].color}`}>{LOOK[kind].mark}</span>
            <h2 className="flex-1 font-display text-lg font-semibold">{label}</h2>
            {items.length > 0 && <span className="text-soft tabular-nums">{items.length}</span>}
          </div>
          {items.length ? (
            <ul className="divide-y divide-line">
              {items.map((email) => <EmailRow key={email.id} email={email} today={today} seen={seen} tasked={tasked.has(email.id)} />)}
            </ul>
          ) : <p className="py-3 text-soft">{LOOK[kind].empty}</p>}
        </section>
      ))}
      {seen && groups.every((g) => !g.items.length) && <p className="mt-5 rounded-2xl bg-surface p-5 text-soft">Nada por aqui.</p>}

      <p className="mt-3"><Link href={{ pathname: "/emails", query: { ...(tab === "jogos" && { aba: tab }), ...(!seen && { vistos: "1" }) } }} className="inline-flex min-h-10 items-center text-sm text-soft hover:text-ink">
        {seen ? "Voltar aos novos" : "Ver os que já vi"}
      </Link></p>

      {!seen && (
        <section className="mt-6 border-t border-line pt-5">
          <h2 className="font-medium">Atualizar</h2>
          <p className="mt-1 mb-3 text-soft">O app não entra na sua caixa de entrada. O seu Claude lê o Gmail e manda para cá só o resumo.</p>
          {seenAt ? <CopyText label="Pedido para o Claude" text="Atualize meus e-mails no Meu Dia" />
            : <Link href="/configuracoes/claude" className="btn border border-line">Conectar o Claude</Link>}
          {seenAt && <p className="mt-2 text-sm text-soft">Cole no app do Claude, com o Gmail conectado lá.</p>}
        </section>
      )}
    </>
  );
}
