import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/actions";
import { CopyText } from "@/components/copy-text";
import { PageHeader, Section } from "@/components/ui";
import { claudeStatus } from "@/lib/claude-account";
import { formatRelative, nowLocal } from "@/lib/dates";
import { EMAIL_TABS, gmailUrl, isPast, loadEmails, sortEmails, type Email, type EmailTab } from "@/lib/emails";
import { act } from "@/lib/offline/act";
import { requireUser, unwrap } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "E-mails" };

const EMPTY: Record<string, string> = {
  faculdade: "Nada novo da faculdade.", linkedin: "Nada novo do LinkedIn.",
  jogos_oferta: "Nenhuma oferta guardada.", jogos_compra: "Nenhuma compra encontrada nos seus e-mails.",
};

function EmailCard({ email, today, seen, tasked }: { email: Email; today: string; seen: boolean; tasked: boolean }) {
  const past = isPast(email, today);
  return (
    <li className="rounded-2xl bg-surface p-4">
      <p className="text-sm text-soft">{email.sender && `${email.sender}, `}{formatRelative(email.received_on, today).toLowerCase()}</p>
      <h3 className="mt-0.5 text-lg leading-snug font-medium break-words">{email.title}</h3>
      {email.due_date && (
        <p className={`mt-1 ${past ? "text-soft" : "font-medium text-accent"}`}>{past ? "Prazo acabou" : "Até"} {formatRelative(email.due_date, today).toLowerCase()}</p>
      )}
      {email.summary && <p className="mt-2 break-words whitespace-pre-line text-soft">{email.summary}</p>}
      <div className="mt-2 -ml-3 flex flex-wrap items-center">
        <a href={gmailUrl(email.message_id)} target="_blank" rel="noopener noreferrer" className="btn btn-quiet px-3 text-sm">Abrir no Gmail</a>
        {!seen && !past && (tasked ? <Link href="/tarefas" className="btn btn-quiet px-3 text-sm">Está nas tarefas</Link>
          : <ActionButton action={act("emailToTask", email.id)}>Virar tarefa</ActionButton>)}
        <ActionButton action={act("archiveItem", "emails", email.id, !seen)}>{seen ? "Voltar" : "Já vi"}</ActionButton>
      </div>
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
  const groups = EMAIL_TABS[tab].groups.map(([kind, label]) => ({ kind, label, items: emails.filter((e) => e.category === kind) }));

  return (
    <>
      <PageHeader title="E-mails" />
      <nav aria-label="E-mails" className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
        {(Object.keys(EMAIL_TABS) as EmailTab[]).map((key) => (
          <Link key={key} href={key === "jogos" ? "/emails?aba=jogos" : "/emails"} aria-current={key === tab ? "page" : undefined}
            className={`press inline-flex min-h-11 items-center justify-center rounded-lg ${key === tab ? "bg-raised font-medium text-ink" : "text-soft hover:text-ink"}`}>
            {EMAIL_TABS[key].label}
          </Link>
        ))}
      </nav>
      {seen && <p className="mt-5 text-soft">E-mails que você já viu.</p>}

      {groups.filter((g) => g.items.length > 0 || (!seen && EMPTY[g.kind])).map(({ kind, label, items }) => (
        <Section key={kind} title={label}>
          {items.length ? (
            <ul className="rise mt-2 grid gap-3">
              {items.map((email) => <EmailCard key={email.id} email={email} today={today} seen={seen} tasked={tasked.has(email.id)} />)}
            </ul>
          ) : <p className="border-y border-line py-4 text-soft">{EMPTY[kind]}</p>}
        </Section>
      ))}
      {seen && groups.every((g) => !g.items.length) && <p className="mt-5 border-y border-line py-6 text-soft">Nada por aqui.</p>}

      <p className="mt-4"><Link href={{ pathname: "/emails", query: { ...(tab === "jogos" && { aba: tab }), ...(!seen && { vistos: "1" }) } }} className="inline-flex min-h-10 items-center text-sm text-soft hover:text-ink">
        {seen ? "Voltar aos novos" : "Ver os que já vi"}
      </Link></p>

      <Section title="Atualizar">
        <p className="mt-1 mb-3 text-soft">O app não entra na sua caixa de entrada. O seu Claude lê o Gmail e manda para cá só o resumo.</p>
        {seenAt ? <CopyText label="Pedido para o Claude" text="Atualize meus e-mails no Meu Dia" />
          : <Link href="/configuracoes/claude" className="btn border border-line">Conectar o Claude</Link>}
        {seenAt && <p className="mt-2 text-sm text-soft">Cole no app do Claude, com o Gmail conectado lá.</p>}
      </Section>
    </>
  );
}
