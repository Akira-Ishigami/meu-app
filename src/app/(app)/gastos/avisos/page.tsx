import type { Metadata } from "next";
import { headers } from "next/headers";
import { ActionButton } from "@/components/actions";
import { CaptureKey, TryNotice } from "@/components/capture";
import { CopyText } from "@/components/copy-text";
import { List, PageHeader, Section } from "@/components/ui";
import { EyeButton, Secret, SecretText } from "@/components/year-income";
import { resolveNotice, stopCapture } from "@/lib/actions/notices";
import { formatTimestamp } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import type { Notice } from "@/lib/notices";
import { requireUser, unwrap } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Gastos automáticos" };

const WAYS = [
  ["E-mail do banco", "Gatilho E-mail, com o remetente do banco. Ligue no app do banco o aviso de compra por e-mail."],
  ["SMS do banco", "Gatilho Mensagem, com uma palavra que sempre aparece, como \"compra\"."],
  ["Pagamento por aproximação", "Gatilho Transação, com os cartões da Carteira. Só vale para o que você paga encostando o iPhone."],
  ["Notificação do app do banco", "Gatilho Notificação, que só existe a partir do iOS 27. Há relatos de que ele falha com apps de banco, então prefira os outros."],
];
const STATUS = { lancado: "Lançado", conferir: "Para conferir", ignorado: "Ignorado" };

export default async function NoticesPage() {
  const supabase = await requireUser();
  const host = (await headers()).get("host") ?? "";
  const isLocal = /^(localhost|127\.)/.test(host);
  const [keys, doubts, recent] = await Promise.all([
    supabase.from("capture_keys").select("last_used_at").is("archived_at", null).returns<{ last_used_at: string | null }[]>(),
    supabase.from("notices").select("*").eq("status", "conferir").order("created_at", { ascending: false }).returns<Notice[]>(),
    supabase.from("notices").select("*").neq("status", "conferir").order("created_at", { ascending: false }).limit(20).returns<Notice[]>(),
  ]);
  const key = unwrap(keys)?.[0];
  const pending = unwrap(doubts) ?? [];
  const last = unwrap(recent) ?? [];

  return (
    <>
      <PageHeader title="Gastos automáticos"><EyeButton small /></PageHeader>
      <p className="text-soft">Quando o banco avisa uma compra, o iPhone manda o aviso para cá e o gasto entra sozinho, com loja, valor e categoria.</p>

      {pending.length > 0 && (
        <Section title="Para conferir">
          <ul className="mt-3 grid gap-4">
            {pending.map((n) => (
              <li key={n.id} className="rounded-2xl bg-surface p-4">
                <p className="flex justify-between gap-3 text-lg font-medium"><span className="min-w-0 break-words">{n.description}</span><span className="shrink-0 tabular-nums"><Secret>{formatMoney(n.amount_cents!)}</Secret></span></p>
                <p className="mt-1">{n.reason}</p>
                <p className="mt-2 text-sm break-words text-soft"><SecretText text={n.raw} /></p>
                <div className="mt-3 -ml-3 flex flex-wrap">
                  <ActionButton action={resolveNotice.bind(null, n.id, "gasto")}>Lançar gasto</ActionButton>
                  <ActionButton action={resolveNotice.bind(null, n.id, "ganho")}>Lançar ganho</ActionButton>
                  <ActionButton action={resolveNotice.bind(null, n.id, "ignorar")}>Ignorar</ActionButton>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {last.length > 0 && (
        <Section title="Últimos avisos">
          <List>
            {last.map((n) => (
              <li key={n.id} className="py-3">
                <p className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">{n.description || n.reason}</span>
                  {n.amount_cents && <span className="shrink-0 tabular-nums">{n.kind === "ganho" ? "+" : "−"} <Secret>{formatMoney(n.amount_cents)}</Secret></span>}
                </p>
                <p className="text-sm text-soft">{STATUS[n.status]}, {formatTimestamp(n.created_at)}{n.app && `, ${n.app}`}</p>
              </li>
            ))}
          </List>
          <p className="mt-3 text-sm text-soft">O banco avisa só o total. Se você parcelou, toque no lançamento em Ganhos e gastos e escolha as parcelas. Para corrigir valor, nome ou categoria, toque no lançamento em Ganhos e gastos. Na próxima compra na mesma loja, a categoria já vem certa.</p>
        </Section>
      )}

      <Section title="Testar um aviso">
        <p className="mt-2 text-soft">Cole aqui um aviso do seu banco para ver o que o app entende. Nada é gravado.</p>
        <TryNotice />
      </Section>

      <Section title="Ligar no iPhone">
        <p className="mt-2 text-soft">{key ? (key.last_used_at ? `Ligado. Último aviso em ${formatTimestamp(key.last_used_at)}.` : "Chave criada. Ainda não chegou nenhum aviso.") : "Desligado."}</p>
        {isLocal ? (
          <p className="mt-3 rounded-xl bg-surface p-4">O iPhone só alcança o app depois de publicado na internet. Por enquanto, use o teste acima.</p>
        ) : (
          <>
            <CaptureKey active={Boolean(key)} />
            <h3 className="mt-6 font-medium">1. Escolha por onde o banco avisa</h3>
            <p className="mt-2 text-soft">No app Atalhos, abra Automação, toque em + e escolha um gatilho. Marque Executar Imediatamente.</p>
            <ul className="mt-3 grid gap-3">
              {WAYS.map(([name, how]) => <li key={name} className="rounded-2xl bg-surface p-4"><p className="font-medium">{name}</p><p className="mt-1 text-soft">{how}</p></li>)}
            </ul>
            <h3 className="mt-6 font-medium">2. Mande para o app</h3>
            <ol className="mt-2 grid list-decimal gap-2 pl-5">
              <li>
                Na automação, crie um atalho novo com a ação Obter Conteúdo de URL e este endereço:
                <div className="mt-2"><CopyText text={`https://${host}/api/captura`} label="Endereço para o Atalhos" /></div>
              </li>
              <li>Mude o método para POST e o corpo para JSON.</li>
              <li>Crie o campo de texto <strong>chave</strong> e cole a chave gerada acima.</li>
              <li>Para e-mail, mensagem ou notificação, crie o campo <strong>texto</strong> com a variável Entrada do Atalho. Se der para escolher uma parte dela, use o conteúdo.</li>
              <li>Para aproximação, crie os campos <strong>loja</strong> e <strong>valor</strong>, com o comerciante e o valor da transação.</li>
            </ol>
            <p className="mt-3 text-sm text-soft">Comece por um caminho só. Se dois avisarem a mesma compra, o segundo fica para conferir. Os nomes podem mudar um pouco no seu iPhone.</p>
          </>
        )}
        {key && <div className="mt-4 -ml-3"><ActionButton confirm="Desligar? O app para de aceitar avisos até você gerar outra chave." action={stopCapture}>Desligar</ActionButton></div>}
      </Section>
    </>
  );
}
