import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { ActionButton } from "@/components/actions";
import { CopyText } from "@/components/copy-text";
import { FormSheet } from "@/components/form-sheet";
import { Field, PageHeader } from "@/components/ui";
import { disconnectClaude, removeClaudeKey } from "@/lib/actions/claude";
import { claudeStatus, connectorUrl } from "@/lib/claude-account";
import { formatTimestamp } from "@/lib/dates";
import { act } from "@/lib/offline/act";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Conectar o Claude" };

const card = "grid justify-items-start gap-3 rounded-2xl bg-surface p-4";
const outside = "underline underline-offset-4";

export default async function ClaudePage({ searchParams }: PageProps<"/configuracoes/claude">) {
  const { conexao } = await searchParams;
  const supabase = await requireUser();
  const [{ seenAt, keyEnd, chat }, head] = await Promise.all([claudeStatus(supabase), headers()]);
  const host = head.get("x-forwarded-host") ?? head.get("host") ?? "";
  const local = /^(localhost|127\.)/.test(host);
  const address = `https://${host}/api/mcp`;

  return (
    <>
      <PageHeader title="Conectar o Claude" />
      <section className={card}>
        <h2 className="font-display text-xl font-semibold">{seenAt ? "Seu Claude está conectado" : "Com a sua assinatura"}</h2>
        {conexao === "falhou" && <p role="alert" className="text-danger">A conexão não foi concluída. Toque em Conectar e tente de novo.</p>}
        <p className="text-soft">
          {seenAt ? `Último uso em ${formatTimestamp(seenAt)}. Peça no app do Claude, por exemplo: "atualize meus e-mails no Meu Dia".`
            : "O app do Claude no seu celular passa a ler e gravar aqui. Não paga nada a mais."}
        </p>
        {local ? (
          <p className="rounded-xl bg-raised p-3">Falta publicar o app na internet. O Claude não alcança o seu computador, então o botão de conectar aparece aqui depois disso.</p>
        ) : (
          <>
            {!seenAt && (
              <ol className="grid list-decimal gap-1 pl-5">
                <li>Toque no botão. O Claude abre com o nome e o endereço preenchidos.</li>
                <li>Confirme para adicionar e toque em Conectar.</li>
                <li>Volta para cá sozinho: toque em Autorizar.</li>
              </ol>
            )}
            <a href={connectorUrl(address)} target="_blank" rel="noopener noreferrer" className={seenAt ? "btn border border-line" : "btn btn-accent"}>
              {seenAt ? "Conectar de novo" : "Conectar meu Claude"}
            </a>
            <details className="w-full">
              <summary className="min-h-10 cursor-pointer content-center text-sm text-soft">Não preencheu? Copie o endereço</summary>
              <div className="mt-2"><CopyText text={address} /></div>
            </details>
          </>
        )}
        {seenAt && <div className="-ml-3"><ActionButton confirm="O Claude deixa de acessar o app. Desconectar?" action={disconnectClaude}>Desconectar</ActionButton></div>}
      </section>

      <section className={`${card} mt-4`}>
        <h2 className="font-display text-xl font-semibold">{chat ? "Conversa no app ligada" : "Conversar aqui dentro"}</h2>
        <p className="text-soft">
          {chat ? `As mensagens, as fotos da conversa e os dados consultados vão para a Anthropic, e cada uso é cobrado na conta da chave${keyEnd ? ` que termina em ${keyEnd}` : ""}.`
            : "Usa uma chave da API, cobrada por uso e separada da sua assinatura. O Claude não deixa outros apps entrarem com a assinatura."}
        </p>
        {chat && <Link href="/assistente" className="btn btn-accent">Abrir a conversa</Link>}
        <FormSheet title="Chave do Claude" trigger={chat ? "Trocar a chave" : "Colocar a chave"} triggerClassName="btn border border-line" action={act("saveClaudeKey")}>
          <ol className="grid list-decimal gap-3 pl-5">
            <li>Entre no <a className={outside} href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener noreferrer">Console da Anthropic</a>, coloque créditos e defina um limite de gasto por mês.</li>
            <li>Crie uma chave em API Keys e copie.</li>
            <li>Cole aqui. O app confere a chave e já liga a conversa.</li>
          </ol>
          <Field label="Chave da API"><input name="api_key" type="password" required autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="sk-ant-" /></Field>
          <p className="text-sm text-soft">Fica guardada cifrada e não aparece de novo. Não mande a chave por mensagem para ninguém.</p>
        </FormSheet>
        {keyEnd && <div className="-ml-3"><ActionButton confirm="Desligar a conversa e retirar a chave?" action={removeClaudeKey}>Retirar a chave</ActionButton></div>}
      </section>
    </>
  );
}
