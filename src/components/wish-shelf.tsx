"use client";

import { diffDays, nowLocal } from "@/lib/dates";
import { CATEGORY_LABEL } from "@/lib/finance";
import { formatMoney } from "@/lib/money";
import { act } from "@/lib/offline/act";
import { storeName } from "@/lib/product";
import { fitText, monthsToBuy, type Wish } from "@/lib/wishes";
import { ActionButton } from "./actions";
import { FormSheet } from "./form-sheet";
import { MethodSelect, MoneyField } from "./money-fields";
import { Sheet } from "./sheet";
import { Field } from "./ui";
import { PRIORITY, WishFields } from "./wish-fields";
import { Secret, SecretText } from "./year-income";

/** Na lista, corta para preencher o quadrado. `full` mostra a foto inteira. */
function Picture({ wish: w, className, full }: { wish: Wish; className: string; full?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element -- foto privada, sem otimização no servidor
  if (w.photo_id) return <img src={`/api/fotos/${w.photo_id}`} alt="" loading="lazy" className={`${className} ${full ? "bg-white object-contain" : "bg-raised object-cover"}`} />;
  return <span aria-hidden className={`${className} grid place-items-center bg-raised font-display font-semibold text-accent-dim uppercase`}>{[...w.name.trim()][0]}</span>;
}

const Price = ({ cents }: { cents: number | null }) => (cents ? <Secret>{formatMoney(cents)}</Secret> : <span className="text-soft">Sem preço</span>);

function WishCard({ wish: w, available, today }: { wish: Wish; available: number | null; today: string }) {
  const fit = fitText(w.price_cents, available);
  const months = monthsToBuy(w.price_cents, available);
  const days = diffDays(nowLocal(new Date(w.created_at)).date, today);
  const badge = fit && (fit.ok ? "Cabe no mês" : months ? `Uns ${months} meses juntando` : "Não cabe no mês");
  return (
    <li>
      <Sheet title={w.name} triggerClassName="press flex w-full items-center gap-4 rounded-2xl bg-surface p-3 text-left" trigger={
        <>
          <Picture wish={w} className="size-24 shrink-0 rounded-xl text-4xl sm:size-28" />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 leading-snug font-medium break-words">{w.name}</span>
            <span className="mt-1 block font-display text-xl font-semibold tabular-nums"><Price cents={w.price_cents} /></span>
            {badge && <span className={`mt-0.5 block text-sm ${fit.ok ? "text-earned-ink" : "text-soft"}`}>{badge}</span>}
            {w.link && <span className="mt-0.5 block truncate text-sm text-soft">{storeName(w.link)}</span>}
          </span>
        </>
      }>
        <div className="-mx-5 -mt-5 mb-5">{w.photo_id ? <Picture wish={w} className="max-h-72 min-h-40 w-full" full /> : <Picture wish={w} className="min-h-40 w-full text-6xl" />}</div>
        <p className="text-sm text-soft">{PRIORITY[w.priority]}, {CATEGORY_LABEL[w.category].toLowerCase()}</p>
        <h2 className="mt-1 font-display text-2xl font-semibold break-words">{w.name}</h2>
        <p className="mt-1 text-xl tabular-nums"><Price cents={w.price_cents} /></p>
        {fit && <p className="mt-3"><SecretText text={fit.text} /></p>}
        {months && <p className="mt-1 text-soft">Guardando tudo o que sobra, dá para comprar em uns {months} meses.</p>}
        <p className="mt-1 text-soft">{days < 1 ? "Anotado hoje." : days === 1 ? "Anotado ontem." : `Anotado há ${days} dias.`}</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <FormSheet title={`Comprou: ${w.name}`} trigger="Comprei" triggerClassName={`btn btn-primary min-h-13 ${w.link ? "" : "col-span-2"}`} action={act("buyWish", w.id)}>
            <MoneyField name="amount_cents" label="Quanto pagou (R$)" cents={w.price_cents} required />
            <div className="grid grid-cols-2 gap-4">
              <Field label="Pagamento"><MethodSelect /></Field>
              <Field label="Data"><input type="date" name="bought_on" required defaultValue={today} /></Field>
            </div>
            <p className="text-sm text-soft">O valor entra sozinho nos seus gastos.</p>
          </FormSheet>
          {w.link && <a href={w.link} target="_blank" rel="noopener noreferrer" className="btn min-h-13 border border-line">Ver na loja</a>}
          <FormSheet title="Editar desejo" trigger="Editar" triggerClassName="btn border border-line" action={act("saveWish", w.id)}><WishFields wish={w} /></FormSheet>
          <span className="grid"><ActionButton confirm="Apagar?" action={act("archiveItem", "wishes", w.id, true)}>Apagar</ActionButton></span>
        </div>
      </Sheet>
    </li>
  );
}

/** Do que mais quer ao que pode esperar. Os títulos só aparecem quando há mais de um grupo. */
export function WishShelf({ wishes, available, today }: { wishes: Wish[]; available: number | null; today: string }) {
  const groups = (["alta", "media", "baixa"] as const).map((priority) => ({ priority, list: wishes.filter((w) => w.priority === priority) })).filter((g) => g.list.length);
  return (
    <div className="rise grid gap-6">
      {groups.map(({ priority, list }) => (
        <section key={priority} aria-label={PRIORITY[priority]}>
          {groups.length > 1 && <h2 className="mb-2 font-medium text-soft">{PRIORITY[priority]}</h2>}
          <ul className="grid gap-3">{list.map((w) => <WishCard key={w.id} wish={w} available={available} today={today} />)}</ul>
        </section>
      ))}
    </div>
  );
}
