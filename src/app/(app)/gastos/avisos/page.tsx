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
      <p className="text-soft">Quando o banco avisa uma compra, o iPhone manda o texto do aviso para cá e o gasto entra sozinho, com loja, valor e categoria.</p>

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
          <p className="mt-3 text-sm text-soft">Para corrigir valor, nome ou categoria, toque no lançamento em Ganhos e gastos. Na próxima compra na mesma loja, a categoria já vem certa.</p>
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
            <h3 className="mt-6 font-medium">Pelo aviso do banco (iOS 27)</h3>
            <ol className="mt-2 grid list-decimal gap-2 pl-5">
              <li>No app Atalhos, crie um atalho, entre em Editar, depois Automação, e escolha Notificação.</li>
              <li>Selecione o app do seu banco.</li>
              <li>
                Adicione a ação Obter Conteúdo de URL, com este endereço:
                <div className="mt-2"><CopyText text={`https://${host}/api/captura`} label="Endereço para o Atalhos" /></div>
              </li>
              <li>Mude o método para POST e o corpo para JSON. Crie dois campos de texto: <strong>chave</strong>, com a chave gerada acima, e <strong>texto</strong>, com a variável da notificação.</li>
              <li>Deixe a automação ligada e sem perguntar antes de executar.</li>
            </ol>
            <p className="mt-3 text-sm text-soft">Os nomes podem mudar um pouco no seu iPhone. O app do banco precisa mostrar pré-visualização nos avisos e não pode estar com a opção Exigir Face ID do iOS.</p>
            <h3 className="mt-6 font-medium">Pelo pagamento por aproximação</h3>
            <p className="mt-2">Use o gatilho Transação e, no lugar de texto, mande os campos <strong>loja</strong> e <strong>valor</strong>. Se ligar os dois, a segunda cópia da mesma compra fica para conferir.</p>
          </>
        )}
        {key && <div className="mt-4 -ml-3"><ActionButton confirm="Desligar? O app para de aceitar avisos até você gerar outra chave." action={stopCapture}>Desligar</ActionButton></div>}
      </Section>
    </>
  );
}
