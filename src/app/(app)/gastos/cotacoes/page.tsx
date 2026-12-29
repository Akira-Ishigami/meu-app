import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { MoneyTabs } from "@/components/money-tabs";
import { QuotesBoard } from "@/components/quotes-board";
import { Empty, PageHeader } from "@/components/ui";
import { nowLocal } from "@/lib/dates";
import { loadFinance } from "@/lib/finance-data";
import { loadQuotes } from "@/lib/quotes-data";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dólar e Bitcoin" };

const BC_LIST = "https://www.bcb.gov.br/estabilidadefinanceira/autorizabc?modalAberto=spsavs-pedido-fase";
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{children}</a>;

function Card({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group rounded-2xl bg-surface px-4">
      <summary className="flex min-h-14 list-none items-center justify-between gap-3 font-display text-lg font-semibold [&::-webkit-details-marker]:hidden">
        <h2>{title}</h2>
        <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-soft transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
      </summary>
      <div className="grid gap-3 pb-5 leading-relaxed">{children}</div>
    </details>
  );
}
const Item = ({ name, children }: { name: string; children: ReactNode }) => <li><span className="font-medium">{name}</span><span className="block text-soft">{children}</span></li>;

export default async function QuotesPage() {
  const supabase = await requireUser();
  const today = nowLocal().date;
  const [{ usd, btc, selic }, { bills }] = await Promise.all([loadQuotes(), loadFinance(supabase, today, today)]);
  const late = bills.filter((b) => !b.paid && b.due_day < Number(today.slice(8))).length;
  return (
    <>
      <PageHeader title="Dólar e Bitcoin" />
      <MoneyTabs current="/gastos/cotacoes" />
      {usd || btc ? <QuotesBoard usd={usd} btc={btc} today={today} /> : <div className="mt-5"><Empty>As fontes de preço não responderam agora. Tente de novo em alguns minutos.</Empty></div>}

      <div className="mt-6 grid gap-3">
        <Card title="Quando começar" open>
          <p>Ninguém sabe o melhor dia. O bitcoin já caiu mais da metade do preço várias vezes. O que dá para saber é se você está pronto:</p>
          <ol className="grid list-decimal gap-3 pl-5">
            <Item name="Contas em dia">{late ? <>No app, {late === 1 ? "há 1 conta vencida" : `há ${late} contas vencidas`} neste mês. <Link href="/gastos" className="text-accent underline underline-offset-4">Resolva primeiro</Link>.</> : "Cartão e empréstimo atrasados cobram mais do que quase todo investimento rende. Pague antes."}</Item>
            <Item name="Reserva guardada">De 3 a 6 meses dos seus gastos, em algo que dá para sacar no dia, como Tesouro Selic ou CDB com liquidez diária.{selic && ` A Selic está em ${selic.toLocaleString("pt-BR")}% ao ano: é com isso que o risco do bitcoin compete.`}</Item>
            <Item name="Só o que pode perder">Uma parte pequena, que não faça falta se cair pela metade. Nunca dinheiro emprestado.</Item>
            <Item name="Prazo longo">Dinheiro que você não vai precisar por alguns anos.</Item>
          </ol>
        </Card>

        <Card title="Como comprar">
          <ul className="grid gap-3">
            <Item name="Um pouco por mês">Um valor fixo, sempre no mesmo dia. Às vezes você compra caro, às vezes barato, e não precisa acertar o momento.</Item>
            <Item name="Comece com pouco">Faça a primeira compra com um valor baixo, só para aprender. Tente também vender e sacar.</Item>
            <Item name="Olhe o preço final">Compare quanto bitcoin chega para você com o mesmo valor. A diferença para o preço desta tela é a taxa.</Item>
            <Item name="Não compre por medo de ficar de fora">Alta forte e notícia animada costumam ser a pior hora para decidir.</Item>
          </ul>
        </Card>

        <Card title="Onde comprar">
          <ul className="grid gap-3">
            <Item name="No banco ou app de investimentos">O mais simples. Itaú, Bradesco, Banco do Brasil, BTG, Safra, XP e PicPay estão entre os que o Banco Central lista como já autorizados a oferecer. Veja se o seu app tem a opção Cripto.</Item>
            <Item name="Em corretora de cripto">Mercado Bitcoin, Foxbit, Binance e Coinbase pediram autorização ao Banco Central e podem funcionar enquanto esperam. Pedido em análise não é autorização.</Item>
            <Item name="Fundo na bolsa (ETF)">Você compra uma cota pelo app de investimentos e não cuida de senha de carteira. Cobra taxa por ano e o imposto segue outra regra.</Item>
          </ul>
          <p>Antes de mandar dinheiro, <Out href={BC_LIST}>confira o nome na lista do Banco Central</Out>. Estes nomes são da lista de 6 de novembro de 2026 e podem mudar. Não é indicação de nenhuma.</p>
        </Card>

        <Card title="Segurança e golpes">
          <ul className="grid list-disc gap-2 pl-5">
            <li>Promessa de lucro certo é golpe. Grupo de sinais, robô que opera por você e conhecido novo que ensina a investir também.</li>
            <li>Nunca passe senha, código do celular ou as 12 ou 24 palavras da carteira. Suporte de verdade não pede.</li>
            <li>Ligue a verificação em duas etapas por aplicativo, não por SMS.</li>
            <li>Baixe o app pela loja oficial, e não por link recebido.</li>
            <li>Bitcoin enviado para o endereço errado não volta.</li>
          </ul>
        </Card>

        <Card title="Imposto">
          <ul className="grid list-disc gap-2 pl-5">
            <li>Em corretora brasileira, quem vende até R$ 35 mil no mês, somando todas as criptos, não paga imposto sobre o lucro.</li>
            <li>Passou disso, paga de 15% a 22,5% sobre o lucro de todas as vendas do mês.</li>
            <li>Em corretora de fora, são 15% ao ano, sem essa isenção.</li>
            <li>Comprar e guardar não gera imposto, mas pode precisar entrar na declaração.</li>
          </ul>
          <p className="text-soft">Regras lidas em dezembro de 2026 em guias do setor. Confirme na <Out href="https://www.gov.br/receitafederal">Receita Federal</Out> ou com um contador antes de vender.</p>
        </Card>
      </div>
      <p className="mt-5 text-sm text-soft">Isto é informação para estudar, não recomendação de investimento.</p>
    </>
  );
}
