import type { Metadata } from "next";
import { ActionButton } from "@/components/actions";
import { FormSheet } from "@/components/form-sheet";
import { CategorySelect, MethodSelect, MoneyField } from "@/components/money-fields";
import { MoneyTabs } from "@/components/money-tabs";
import { PhotoInput } from "@/components/photo-input";
import { EyeButton, Secret, SecretText } from "@/components/year-income";
import { Empty, Field, List, PageHeader, Section } from "@/components/ui";
import { formatRelative, nowLocal } from "@/lib/dates";
import { loadFinance } from "@/lib/finance-data";
import { formatMoney } from "@/lib/money";
import { requireUser } from "@/lib/supabase/server";
import { fitText, loadWishes, wishTotal, type Wish } from "@/lib/wishes";
import { act } from "@/lib/offline/act";

export const metadata: Metadata = { title: "Desejos" };

const PRIORITY = { alta: "Quero muito", media: "Quero", baixa: "Um dia, quem sabe" };

function WishFields({ wish }: { wish?: Wish }) {
  return (
    <>
      <Field label="O que você quer comprar"><input name="name" required maxLength={200} placeholder="Fone, tênis, geladeira" defaultValue={wish?.name} autoFocus={!wish} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <MoneyField name="price_cents" label="Preço, se souber (R$)" cents={wish?.price_cents} />
        <Field label="O quanto quer">
          <select name="priority" defaultValue={wish?.priority ?? "media"}>
            {Object.entries(PRIORITY).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Categoria do gasto"><CategorySelect value={wish?.category ?? "compras"} /></Field>
      <Field label="Link da loja (opcional)"><input name="link" inputMode="url" autoCapitalize="off" maxLength={2000} placeholder="loja.com.br/produto" defaultValue={wish?.link} /></Field>
      <PhotoInput label="Adicionar foto" photoId={wish?.photo_id} />
    </>
  );
}

export default async function WishesPage() {
  const today = nowLocal().date;
  const supabase = await requireUser();
  const [{ wanted, bought }, { summary }] = await Promise.all([loadWishes(supabase), loadFinance(supabase, today, today)]);
  const { available } = summary;

  return (
    <>
      <PageHeader title="Desejos">
        <div className="flex items-center gap-2"><EyeButton small /><FormSheet title="Novo desejo" trigger="Novo" action={act("saveWish", null)}><WishFields /></FormSheet></div>
      </PageHeader>
      <MoneyTabs current="/gastos/desejos" />

      <dl className="mt-6 mb-6 grid grid-cols-2 divide-x divide-line border-y border-line py-4">
        <div className="pr-4"><dt className="text-sm text-soft">Total dos desejos</dt><dd className="mt-1 text-lg font-medium tabular-nums"><Secret>{formatMoney(wishTotal(wanted))}</Secret></dd></div>
        <div className="pl-4">
          <dt className="text-sm text-soft">Deve sobrar no mês</dt>
          <dd className={`mt-1 text-lg font-medium tabular-nums ${available !== null && available < 0 ? "text-danger" : ""}`}>{available === null ? "Informe sua renda" : <Secret>{formatMoney(available)}</Secret>}</dd>
        </div>
      </dl>
      {available === null && wanted.length > 0 && <p className="mb-6 text-soft">Com a renda informada em Ganhos e gastos, eu mostro aqui o que cabe no mês.</p>}

      {wanted.length ? (
        <ul className="rise grid gap-4">
          {wanted.map((w) => {
            const fit = fitText(w.price_cents, available);
            return (
              <li key={w.id} className="rounded-2xl bg-surface p-4">
                <FormSheet title="Editar desejo" action={act("saveWish", w.id)} triggerClassName="flex w-full items-start gap-4 text-left" trigger={
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- foto privada, sem otimização no servidor */}
                    {w.photo_id && <img src={`/api/fotos/${w.photo_id}`} alt="" loading="lazy" className="size-20 shrink-0 rounded-xl object-cover" />}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm text-soft">{PRIORITY[w.priority]}</span>
                      <span className="block font-display text-xl font-semibold break-words">{w.name}</span>
                      <span className="mt-1 block text-lg tabular-nums">{w.price_cents ? <Secret>{formatMoney(w.price_cents)}</Secret> : <span className="text-soft">Sem preço ainda</span>}</span>
                      {fit && <span className={`mt-1 block text-sm ${fit.ok ? "text-soft" : "text-danger"}`}><SecretText text={fit.text} /></span>}
                    </span>
                  </>
                }><WishFields wish={w} /></FormSheet>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <FormSheet title={`Comprou: ${w.name}`} trigger="Comprei" action={act("buyWish", w.id)}>
                    <MoneyField name="amount_cents" label="Quanto pagou (R$)" cents={w.price_cents} required />
                    <div className="grid grid-cols-2 gap-4">
                      <Field label="Pagamento"><MethodSelect /></Field>
                      <Field label="Data"><input type="date" name="bought_on" required defaultValue={today} /></Field>
                    </div>
                    <p className="text-sm text-soft">O valor entra sozinho nos seus gastos.</p>
                  </FormSheet>
                  {w.link && <a href={w.link} target="_blank" rel="noopener noreferrer" className="btn border border-line">Ver na loja</a>}
                  <ActionButton action={act("archiveItem", "wishes", w.id, true)}>Arquivar</ActionButton>
                </div>
              </li>
            );
          })}
        </ul>
      ) : <Empty>Viu algo que quer comprar? Anote aqui com o preço e veja se cabe no mês antes de gastar.</Empty>}

      {bought.length > 0 && (
        <Section title="Já comprei">
          <List>
            {bought.map((w) => (
              <li key={w.id} className="flex items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{w.name}</span>
                  {w.expense && <span className="block text-sm text-soft"><Secret>{formatMoney(w.expense.amount_cents)}</Secret>, {formatRelative(w.expense.spent_on, today).toLowerCase()}</span>}
                </span>
                <ActionButton confirm="Desfazer a compra? O gasto lançado será arquivado." action={act("undoBuyWish", w.id)}>Desfazer</ActionButton>
              </li>
            ))}
          </List>
        </Section>
      )}
    </>
  );
}
