import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { z } from "zod";
import { ActionButton, CheckToggle } from "@/components/actions";
import { DateJump } from "@/components/date-jump";
import { FormSheet } from "@/components/form-sheet";
import { ColumnsChart, CrossChart } from "@/components/money-chart";
import { CategorySelect, MethodSelect, MoneyField } from "@/components/money-fields";
import { MoneyTabs } from "@/components/money-tabs";
import { PhotoInput } from "@/components/photo-input";
import { EyeButton, Secret, SecretText, YearIncome } from "@/components/year-income";
import { ShrinkHeader } from "@/components/shrink-header";
import { Empty, Field, Filters, List, Section } from "@/components/ui";
import { addDays, daysInMonth, formatDayMonth, formatRelative, nowLocal } from "@/lib/dates";
import { CATEGORIES, CATEGORY_LABEL, dueDate, insights, METHOD_LABEL, monthStart, type Bill, type Category, type Expense, type Income } from "@/lib/finance";
import { loadFinance } from "@/lib/finance-data";
import { formatMoney } from "@/lib/money";
import { exampleMoves, exampleTotals, filterMoves, periodTotals, searchMoves, type Move, type MoveFilter } from "@/lib/moves";
import { isPeriod, periodLabel, periodRange, PERIODS, shiftPeriod } from "@/lib/period";
import { requireUser } from "@/lib/supabase/server";
import { act } from "@/lib/offline/act";

export const metadata: Metadata = { title: "Dinheiro" };

function ExpenseFields({ expense, today }: { expense?: Expense; today: string }) {
  return (
    <>
      <MoneyField name="amount_cents" label="Valor (R$)" cents={expense?.amount_cents} required />
      <Field label="Com o que foi"><input name="description" required maxLength={200} defaultValue={expense?.description} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Categoria"><CategorySelect value={expense?.category ?? "mercado"} /></Field>
        <Field label="Pagamento">
          <MethodSelect value={expense?.method} />
        </Field>
      </div>
      <Field label="Data"><input type="date" name="spent_on" required defaultValue={expense?.spent_on ?? today} /></Field>
      <PhotoInput label="Anexar comprovante" photoId={expense?.photo_id} />
    </>
  );
}

function IncomeFields({ income, today }: { income?: Income; today: string }) {
  return (
    <>
      <MoneyField name="amount_cents" label="Valor (R$)" cents={income?.amount_cents} required />
      <Field label="De onde veio"><input name="description" required maxLength={200} placeholder="Salário, venda, serviço" defaultValue={income?.description} /></Field>
      <Field label="Data"><input type="date" name="received_on" required defaultValue={income?.received_on ?? today} /></Field>
    </>
  );
}

function BillFields({ bill }: { bill?: Bill }) {
  return (
    <>
      <Field label="Nome"><input name="name" required maxLength={200} placeholder="Luz, internet, aluguel" defaultValue={bill?.name} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <MoneyField name="amount_cents" label="Valor (R$)" cents={bill?.amount_cents} required />
        <Field label="Vence no dia"><input type="number" name="due_day" min={1} max={31} required defaultValue={bill?.due_day} /></Field>
      </div>
      <Field label="Categoria"><CategorySelect value={bill?.category ?? "contas"} /></Field>
    </>
  );
}

function BudgetSheet({ trigger, triggerClassName, income, limits }: { trigger: string; triggerClassName: string; income: number | null; limits: Partial<Record<Category, number | null>> }) {
  return (
    <FormSheet title="Renda e limites do mês" trigger={trigger} triggerClassName={triggerClassName} action={act("saveBudget")}>
      <MoneyField name="income" label="Renda mensal prevista (R$)" cents={income} />
      <p className="text-sm text-soft">É a previsão, usada até o dinheiro entrar. O que já entrou, lance em Ganho.</p>
      <p className="text-sm text-soft">Limite por categoria. Deixe em branco para não limitar.</p>
      <div className="grid grid-cols-2 gap-4">
        {CATEGORIES.map((c) => <MoneyField key={c} name={c} label={CATEGORY_LABEL[c]} cents={limits[c]} />)}
      </div>
    </FormSheet>
  );
}

const KINDS = [["tudo", "Tudo"], ["ganhos", "Ganhos"], ["gastos", "Gastos"]] as [string, string][];
const NEIGHBORS = { dia: ["Dia anterior", "Próximo dia"], semana: ["Semana anterior", "Próxima semana"], mes: ["Mês anterior", "Próximo mês"], ano: ["Ano anterior", "Próximo ano"] };
const DAY_BARS = 12;

/** No dia, cada lançamento vira uma barra. */
function DayBars({ moves }: { moves: Move[] }) {
  const sorted = moves.toSorted((a, b) => b.amount_cents - a.amount_cents);
  return (
    <>
      <ul className="grid gap-3 py-2">
        {sorted.slice(0, DAY_BARS).map((m) => (
          <li key={m.id}>
            <span className="flex justify-between gap-3"><span className="min-w-0 truncate">{m.description}</span><span className="shrink-0 tabular-nums">{m.kind === "ganho" ? "+" : "−"} <Secret>{formatMoney(m.amount_cents)}</Secret></span></span>
            <span className="mt-1 block h-3"><span className={`grow-side block h-full rounded-r-sm ${m.kind === "ganho" ? "bg-earned" : "bg-spent"}`} style={{ width: `${Math.max((m.amount_cents / sorted[0].amount_cents) * 100, 1)}%` }} /></span>
          </li>
        ))}
      </ul>
      {sorted.length > DAY_BARS && <p className="text-sm text-soft">Os outros {sorted.length - DAY_BARS} estão na lista abaixo.</p>}
    </>
  );
}

function MoveText({ move: m, today }: { move: Move; today: string }) {
  return (
    <>
      <span className="min-w-0">
        <span className="block truncate">{m.description}</span>
        <span className="block text-sm text-soft">{formatRelative(m.day, today)}, {m.kind === "gasto" ? `${CATEGORY_LABEL[m.category!]}, ${METHOD_LABEL[m.method!]}${m.photo_id ? ", com foto" : ""}` : "Ganho"}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2 tabular-nums"><span className={`h-2.5 w-2.5 rounded-sm ${m.kind === "ganho" ? "bg-earned" : "bg-spent"}`} /><span>{m.kind === "ganho" ? "+" : "−"} <Secret>{formatMoney(m.amount_cents)}</Secret></span></span>
    </>
  );
}

export default async function ExpensesPage({ searchParams }: PageProps<"/gastos">) {
  const params = await searchParams;
  const text = (key: string) => (typeof params[key] === "string" ? params[key].trim().slice(0, 200) : "");
  const today = nowLocal().date;
  const period = isPeriod(params.periodo) ? params.periodo : "mes";
  const date = z.iso.date().safeParse(params.data).success && text("data") >= "2000-01-01" ? text("data") : today;
  const range = periodRange(period, date);
  const month = monthStart(date);
  const isMonth = period === "mes";
  const isYear = period === "ano";

  const q = text("q");
  const kind = KINDS.some(([k]) => k === params.ver) ? (params.ver as MoveFilter["kind"]) : "tudo";
  const category = CATEGORIES.find((c) => c === params.categoria) ?? null;
  const everywhere = params.onde === "tudo";
  const filtering = Boolean(q || category || everywhere);
  const filter: MoveFilter = { from: everywhere ? null : range.from, to: everywhere ? null : range.to, text: q, kind, category };
  const dayFilter: MoveFilter = { ...range, text: "", kind: "tudo", category: null };

  // O exemplo é montado na hora, só para mostrar a tela. Nada dele é gravado.
  const example = params.exemplo === "1" ? exampleMoves(today) : null;
  const supabase = await requireUser();
  const [finance, totals, list, dayMoves, otherYear, doubts] = await Promise.all([
    loadFinance(supabase, month, today),
    example ? exampleTotals(example, period, date) : periodTotals(supabase, period, date),
    example ? filterMoves(example, filter) : searchMoves(supabase, filter),
    period !== "dia" ? null : example ? filterMoves(example, dayFilter) : searchMoves(supabase, dayFilter),
    isYear ? null : example ? exampleTotals(example, "ano", date) : periodTotals(supabase, "ano", date),
    supabase.from("notices").select("id", { count: "exact", head: true }).eq("status", "conferir"),
  ]);
  const { bills, limits, income, summary: s } = finance;
  const { earned, spent, points } = totals;
  const balance = earned - spent;
  const biggest = Math.max(earned, spent);
  // Contas, limites e dicas são sempre de um mês, e só dos dados de verdade.
  const monthly = isMonth && !example;
  const tips = monthly && month === monthStart(today) ? insights(s) : [];
  const difference = s.total - s.previousToDate;

  const query: Record<string, string> = {
    periodo: period, data: date, ver: kind,
    ...(q && { q }), ...(category && { categoria: category }), ...(everywhere && { onde: "tudo" }), ...(example && { exemplo: "1" }),
  };
  const realQuery = { ...query };
  delete realQuery.exemplo;
  const arrow = "btn btn-quiet px-3 text-xl";

  // Linha do mês: soma acumulada até hoje.
  let [sumEarned, sumSpent] = [0, 0];
  const line = isMonth ? points.map((p, i) => ({ ...p, date: addDays(range.from, i), earned: (sumEarned += p.earned), spent: (sumSpent += p.spent) })).filter((p) => p.date <= today) : [];
  // Último dia em que o gasto passou do que tinha entrado e não voltou mais.
  const crossed = balance < 0 ? line[line.findLastIndex((d) => d.spent <= d.earned) + 1] : undefined;
  // Ou o dia em que os ganhos passaram à frente e ficaram.
  const ahead = line[line.findLastIndex((d) => d.spent > d.earned) + 1];
  const isEmpty = !biggest || (isMonth && !line.length);
  const empty = isEmpty ? (
    <>
      <p className="text-soft">{range.from > today ? "Este período ainda não começou." : "Nada lançado neste período."}</p>
      <Link href={{ query: { ...query, data: today, exemplo: "1" } }} scroll={false} className="btn mt-3 border border-line">Ver com exemplo</Link>
    </>
  ) : undefined;
  const yearIncome = <YearIncome year={date.slice(0, 4)} points={(otherYear ?? totals).points} href={isYear ? undefined : `?${new URLSearchParams({ ...query, periodo: "ano" })}`} />;
  const categories = monthly ? s.byCategory : totals.categories.map((c) => ({ ...c, limit: null }));

  return (
    <>
      <ShrinkHeader>
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 data-fade className="font-display text-xl font-semibold">Dinheiro</h1>
          <div data-keep className="-mr-3 flex items-center">
            <Link href={{ query: { ...query, data: shiftPeriod(period, date, -1) } }} scroll={false} className={arrow} aria-label={NEIGHBORS[period][0]}>‹</Link>
            <DateJump label={periodLabel(period, date, today)} date={date} query={query} />
            <Link href={{ query: { ...query, data: shiftPeriod(period, date, 1) } }} scroll={false} className={arrow} aria-label={NEIGHBORS[period][1]}>›</Link>
          </div>
        </div>
        <div data-fade className="mt-3 flex items-center justify-between gap-3 text-soft"><p>{balance < 0 ? "Gastou a mais do que recebeu" : "Sobrando do que recebeu"}</p><EyeButton small /></div>
        <p data-pin="22" className={`balance mt-1 w-fit font-display ${balance < 0 ? "text-danger" : ""}`}><Secret>{formatMoney(Math.abs(balance))}</Secret></p>
        {monthly && s.previousToDate > 0 && (
          <p data-fade className="mt-2 text-sm text-soft">
            {difference === 0 ? "Gastos iguais ao" : <>Gastos <Secret>{formatMoney(Math.abs(difference))}</Secret> {difference > 0 ? "maiores" : "menores"} que no</>} mesmo período do mês anterior
          </p>
        )}
      </ShrinkHeader>
      <MoneyTabs current="/gastos" />

      {example && (
        <div role="status" className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-accent-dim p-4">
          <p><span className="font-medium text-accent">Exemplo.</span> Estes valores são inventados e não ficam salvos.</p>
          <Link href={{ query: realQuery }} scroll={false} className="btn btn-primary shrink-0">Sair</Link>
        </div>
      )}

      {!example && Boolean(doubts.count) && (
        <Link href="/gastos/avisos" className="press mt-5 flex min-h-13 items-center justify-between gap-3 rounded-xl border border-accent-dim px-4 py-3">
          <span>{doubts.count === 1 ? "1 aviso do banco para conferir" : `${doubts.count} avisos do banco para conferir`}</span><span className="text-accent">Ver</span>
        </Link>
      )}

      {isYear && yearIncome}

      <dl className="mt-6 grid gap-3">
        {([["Ganhos", earned, "bg-earned"], ["Gastos", spent, "bg-spent"]] as const).map(([label, value, color]) => (
          <div key={label}>
            <div className="flex items-baseline justify-between gap-3"><dt className="text-soft">{label}</dt><dd className="text-lg font-medium tabular-nums"><Secret>{formatMoney(value)}</Secret></dd></div>
            <div className="mt-1 h-3 rounded-sm bg-raised">
              {value > 0 && <div className={`grow-side h-full rounded-sm ${color}`} style={{ width: `${Math.max((value / biggest) * 100, 1)}%` }} />}
            </div>
          </div>
        ))}
      </dl>

      {!example && (
        <div className="mt-6 grid grid-cols-2 gap-3">
          <FormSheet title="Novo ganho" trigger="Lançar ganho" triggerClassName="btn min-h-13 border border-line" action={act("saveIncome", null)}><IncomeFields today={today} /></FormSheet>
          <FormSheet title="Novo gasto" trigger="Lançar gasto" triggerClassName="btn btn-primary min-h-13" action={act("saveExpense", null)}><ExpenseFields today={today} /></FormSheet>
          <Link href="/gastos/avisos" className="col-span-2 inline-flex min-h-11 items-center justify-self-start text-soft hover:text-ink">Lançar sozinho pela notificação do banco</Link>
        </div>
      )}

      {!isYear && yearIncome}

      <section className="mt-8 rounded-xl bg-surface p-4">
        <h2 className="font-display text-lg font-semibold">Ganhos e gastos</h2>
        <nav aria-label="Período do gráfico" className="mt-3 mb-3 grid grid-cols-4 gap-1 rounded-xl bg-ground p-1">
          {Object.entries(PERIODS).map(([value, label]) => (
            <Link key={value} href={{ query: { ...query, periodo: value } }} scroll={false} aria-current={value === period ? "true" : undefined}
              className={`press inline-flex min-h-11 items-center justify-center rounded-lg text-[clamp(0.875rem,4vw,1rem)] ${value === period ? "bg-raised font-medium text-ink" : "text-soft hover:text-ink"}`}>{label}</Link>
          ))}
        </nav>
        {isMonth ? (
          <>
            <CrossChart key={month} days={daysInMonth(month)} empty={empty}
              points={line.map((d) => ({ label: `Até ${formatDayMonth(d.date)}`, tick: d.date.slice(8), earned: d.earned, spent: d.spent }))} />
            {!isEmpty && <p className="mt-2">{crossed ? `Desde ${formatDayMonth(crossed.date)}, os gastos estão acima dos ganhos.` : ahead && ahead !== line[0] ? `Desde ${formatDayMonth(ahead.date)}, os ganhos estão acima dos gastos.` : "Até aqui, os ganhos cobrem os gastos."}</p>}
          </>
        ) : period === "dia" ? (
          empty ? <div className="grid justify-items-center py-10 text-center">{empty}</div> : <DayBars moves={dayMoves!.moves} />
        ) : (
          <ColumnsChart key={period + range.from} points={points} title={period === "ano" ? "Ganhos e gastos por mês" : "Ganhos e gastos por dia"} empty={empty} />
        )}
      </section>

      {monthly && (
        <dl className="mt-6 grid grid-cols-2 divide-x divide-line border-y border-line py-4">
          <div className="pr-4"><dt className="text-sm text-soft">Contas a pagar</dt><dd className="mt-1 text-lg font-medium tabular-nums"><Secret>{formatMoney(s.billsPending)}</Secret></dd></div>
          <div className="pl-4">
            <dt className="text-sm text-soft">Deve sobrar no mês</dt>
            <dd className={`mt-1 text-lg font-medium tabular-nums ${s.available !== null && s.available < 0 ? "text-danger" : ""}`}>
              {s.available === null ? <BudgetSheet trigger="Informar renda" triggerClassName="min-h-8 text-left text-accent underline underline-offset-4" income={income} limits={limits} /> : <Secret>{formatMoney(s.available)}</Secret>}
            </dd>
          </div>
        </dl>
      )}

      {categories.length > 0 && (
        <Section title="Para onde foi o dinheiro">
          <ul className="mt-3 grid gap-4">
            {categories.map((c) => {
              // Com limite, a barra mostra o quanto dele foi usado; sem limite, a parte no total do período.
              const base = c.limit ?? spent;
              const percent = base ? Math.round((c.total / base) * 100) : 0;
              const over = c.limit !== null && c.total > c.limit;
              return (
                <li key={c.category}>
                  <div className="flex justify-between gap-3">
                    <span>{CATEGORY_LABEL[c.category]}</span>
                    <span className="tabular-nums"><Secret>{formatMoney(c.total)}</Secret>{c.limit && <span className="text-soft"> de <Secret>{formatMoney(c.limit)}</Secret></span>}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-raised">
                    <div className={`grow-side h-full rounded-full ${over ? "bg-danger" : c.limit ? "bg-accent" : "bg-soft"}`} style={{ width: `${Math.min(percent, 100)}%` }} />
                  </div>
                  <p className={`mt-1 text-sm ${over ? "text-danger" : "text-soft"}`}>{c.limit ? `${percent}% do limite` : `${percent}% do total${monthly ? ", sem limite" : ""}`}</p>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      <section className="mt-9">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium text-soft">Movimentos</h2>
          <Filters options={KINDS} current={kind} param="ver" base={query} />
        </div>
        <Form action="/gastos" scroll={false} role="search" className="mb-4 grid gap-2">
          <input type="hidden" name="periodo" value={period} />
          <input type="hidden" name="data" value={date} />
          <input type="hidden" name="ver" value={kind} />
          {example && <input type="hidden" name="exemplo" value="1" />}
          <input key={q} type="search" name="q" defaultValue={q} placeholder="Buscar: mercado, pizza, salário" aria-label="Buscar nos lançamentos" />
          <div className="grid grid-cols-2 gap-2">
            <select key={`c${category}`} name="categoria" defaultValue={category ?? ""} aria-label="Categoria">
              <option value="">Toda categoria</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </select>
            <select key={`o${filtering}${everywhere}`} name="onde" defaultValue={filtering && !everywhere ? "periodo" : "tudo"} aria-label="Onde buscar">
              <option value="tudo">Todas as datas</option>
              <option value="periodo">Só este período</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button className="btn flex-1 border border-line">Buscar</button>
            {filtering && <Link href={{ query: { periodo: period, data: date, ver: kind, ...(example && { exemplo: "1" }) } }} scroll={false} className="btn btn-quiet">Limpar</Link>}
          </div>
        </Form>
        {filtering && (
          <p className="mb-3" aria-live="polite">
            {list.matches.toLocaleString("pt-BR")} {list.matches === 1 ? "lançamento" : "lançamentos"} {everywhere ? "em todas as datas" : "neste período"}
            <span className="block text-sm text-soft">Ganhos <Secret>{formatMoney(list.earned)}</Secret>, gastos <Secret>{formatMoney(list.spent)}</Secret></span>
          </p>
        )}
        {list.moves.length ? (
          <List>
            {list.moves.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                {example ? <div className="flex min-w-0 flex-1 items-center justify-between gap-3"><MoveText move={m} today={today} /></div> : (
                  <>
                    <FormSheet
                      title={m.kind === "ganho" ? "Editar ganho" : "Editar gasto"}
                      action={m.kind === "ganho" ? act("saveIncome", m.id) : act("saveExpense", m.id)}
                      triggerClassName="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                      trigger={<MoveText move={m} today={today} />}
                    >
                      {m.kind === "ganho" ? <IncomeFields income={{ ...m, received_on: m.day }} today={today} />
                        : <ExpenseFields expense={{ ...m, category: m.category!, method: m.method!, spent_on: m.day }} today={today} />}
                    </FormSheet>
                    <ActionButton action={act("archiveItem", m.kind === "ganho" ? "incomes" : "expenses", m.id, true)}>Arquivar</ActionButton>
                  </>
                )}
              </li>
            ))}
          </List>
        ) : <Empty>{filtering ? "Nada encontrado. Tente outra palavra ou todas as datas." : "Nada lançado neste período."}</Empty>}
        {list.matches > list.moves.length && <p className="mt-3 text-sm text-soft">Mostrando os {list.moves.length} mais recentes. Use a busca para achar os outros.</p>}
      </section>

      {monthly && (
        <>
      <Section title="Dicas">
        {tips.length > 0 && <ul className="mt-2 grid gap-3">{tips.map((t) => <li key={t}><SecretText text={t} /></li>)}</ul>}
        {!tips.length && <p className="mt-2 text-soft">Informe sua renda e seus limites para receber dicas com os seus números.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={{ pathname: "/assistente", query: { pergunta: "Analise meus gastos deste mês e me dê dicas para economizar." } }} className="btn border border-line">Pedir ajuda ao Claude</Link>
          <BudgetSheet trigger="Renda e limites" triggerClassName="btn btn-quiet border border-line" income={income} limits={limits} />
        </div>
      </Section>

      <section className="mt-9">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-medium text-soft">Contas do mês</h2>
          <FormSheet title="Nova conta fixa" trigger="Nova conta" triggerClassName="btn btn-quiet border border-line" action={act("saveBill", null)}><BillFields /></FormSheet>
        </div>
        {bills.length ? (
          <List>
            {bills.map((b) => {
              const due = dueDate(b, month);
              const late = !b.paid && due < today;
              return (
                <li key={b.id} className="flex items-center gap-3 py-3">
                  <CheckToggle checked={b.paid} label={`Marcar como paga: ${b.name}`} action={act("setBillPaid", b.id, month)} />
                  <FormSheet title="Editar conta" action={act("saveBill", b.id)} triggerClassName="min-w-0 flex-1 text-left" trigger={
                    <>
                      <span className={`block ${b.paid ? "text-soft" : ""}`}>{b.name}, <span className="tabular-nums"><Secret>{formatMoney(b.amount_cents)}</Secret></span></span>
                      <span className={`block text-sm ${late ? "text-danger" : "text-soft"}`}>{b.paid ? "Paga" : late ? `Venceu dia ${due.slice(8)}` : `Vence dia ${due.slice(8)}`}</span>
                    </>
                  }><BillFields bill={b} /></FormSheet>
                  <ActionButton confirm="Arquivar esta conta? Ela deixa de aparecer nos próximos meses." action={act("archiveItem", "bills", b.id, true)}>Arquivar</ActionButton>
                </li>
              );
            })}
          </List>
        ) : <Empty>Cadastre luz, água, internet e aluguel para não perder vencimentos. Ao marcar como paga, o gasto é lançado sozinho.</Empty>}
      </section>
        </>
      )}
    </>
  );
}
