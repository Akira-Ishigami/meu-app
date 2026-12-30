import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/actions";
import { FormSheet } from "@/components/form-sheet";
import { MoneyTabs } from "@/components/money-tabs";
import { List, PageHeader, Section } from "@/components/ui";
import { StoreButton, WishFields, WishFromStore } from "@/components/wish-fields";
import { WishShelf } from "@/components/wish-shelf";
import { EyeButton, Secret } from "@/components/year-income";
import { formatRelative, nowLocal } from "@/lib/dates";
import { loadFinance } from "@/lib/finance-data";
import { formatMoney } from "@/lib/money";
import { act } from "@/lib/offline/act";
import { requireUser } from "@/lib/supabase/server";
import { loadWishes, wishTotal } from "@/lib/wishes";

export const metadata: Metadata = { title: "Desejos" };

export default async function WishesPage() {
  const today = nowLocal().date;
  const supabase = await requireUser();
  const [{ wanted, bought }, { summary }] = await Promise.all([loadWishes(supabase), loadFinance(supabase, today, today)]);
  const { available } = summary;
  const total = wishTotal(wanted);
  const unpriced = wanted.filter((w) => !w.price_cents).length;

  return (
    <>
      <PageHeader title="Desejos">
        <FormSheet title="Novo desejo" trigger="Novo" action={act("saveWish", null)}><WishFields /></FormSheet>
      </PageHeader>
      <WishFromStore />
      <MoneyTabs current="/gastos/desejos" />

      {wanted.length ? (
        <>
          <div className="mt-6 mb-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-soft">{wanted.length} {wanted.length === 1 ? "desejo" : "desejos"}{unpriced > 0 && `, ${unpriced} sem preço`}</p>
              <p className="font-display text-3xl font-semibold tracking-tight tabular-nums"><Secret>{formatMoney(total)}</Secret></p>
              <p className="mt-1 text-soft">{available === null ? <Link href="/gastos" className="underline underline-offset-4">Informe sua renda para saber o que cabe</Link>
                : <>{available < 0 ? "Vão faltar" : "Devem sobrar"} <Secret>{formatMoney(Math.abs(available))}</Secret> neste mês</>}</p>
            </div>
            <EyeButton />
          </div>
          <WishShelf wishes={wanted} available={available} today={today} />
        </>
      ) : (
        <div className="mt-6 grid justify-items-start gap-4 rounded-2xl bg-surface p-5">
          <p className="font-display text-xl font-semibold">Viu algo que quer comprar?</p>
          <p className="text-soft">Guarde com foto e preço. O app mostra se cabe no mês e, quando você comprar, lança o gasto sozinho.</p>
          <FormSheet title="Novo desejo" trigger="Anotar o primeiro" action={act("saveWish", null)}><WishFields /></FormSheet>
        </div>
      )}

      <StoreButton />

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
