"use client";

import { diffDays, nowLocal } from "@/lib/dates";
import { CATEGORY_LABEL } from "@/lib/finance";
import { formatMoney } from "@/lib/money";
import { act } from "@/lib/offline/act";
import { fitText, monthsToBuy, type Wish } from "@/lib/wishes";
import { ActionButton } from "./actions";
import { FormSheet } from "./form-sheet";
import { CategorySelect, MethodSelect, MoneyField } from "./money-fields";
import { PhotoInput } from "./photo-input";
import { Sheet } from "./sheet";
import { Field } from "./ui";
import { Secret, SecretText } from "./year-income";

const PRIORITY = { alta: "Quero muito", media: "Quero", baixa: "Um dia, quem sabe" };

export function WishFields({ wish }: { wish?: Wish }) {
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

function Picture({ wish: w, className }: { wish: Wish; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- foto privada, sem otimização no servidor
  if (w.photo_id) return <img src={`/api/fotos/${w.photo_id}`} alt="" loading="lazy" className={`${className} w-full bg-raised object-cover`} />;
  return <span aria-hidden className={`${className} grid w-full place-items-center bg-raised font-display text-6xl font-semibold text-accent-dim uppercase`}>{[...w.name.trim()][0]}</span>;
}

const Price = ({ cents }: { cents: number | null }) => (cents ? <Secret>{formatMoney(cents)}</Secret> : <span className="text-soft">Sem preço</span>);

function WishCard({ wish: w, available, today, wide }: { wish: Wish; available: number | null; today: string; wide: boolean }) {
  const fit = fitText(w.price_cents, available);
  const months = monthsToBuy(w.price_cents, available);
  const days = diffDays(nowLocal(new Date(w.created_at)).date, today);
  const badge = fit && (fit.ok ? "Cabe no mês" : months ? `Uns ${months} meses juntando` : "Não cabe no mês");
  return (
    <li className={wide ? "col-span-2" : ""}>
      <Sheet title={w.name} triggerClassName="press block h-full w-full overflow-hidden rounded-2xl bg-surface text-left" trigger={
        <>
          <Picture wish={w} className={wide ? "aspect-[2/1]" : "aspect-square"} />
          <span className="block p-3">
            {wide && <span className="block text-sm text-accent">O que você mais quer</span>}
            <span className={`font-display leading-tight font-semibold break-words ${wide ? "block text-2xl" : "line-clamp-2 text-lg"}`}>{w.name}</span>
            <span className="mt-1 block tabular-nums"><Price cents={w.price_cents} /></span>
            {badge && <span className={`mt-1 block text-sm ${fit.ok ? "text-earned-ink" : "text-soft"}`}>{badge}</span>}
          </span>
        </>
      }>
        <div className="-mx-5 -mt-5 mb-5"><Picture wish={w} className="max-h-72 min-h-40" /></div>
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
          <span className="grid"><ActionButton action={act("archiveItem", "wishes", w.id, true)}>Arquivar</ActionButton></span>
        </div>
      </Sheet>
    </li>
  );
}

/** Vitrine: o mais desejado em destaque e os outros lado a lado. */
export function WishShelf({ wishes, available, today }: { wishes: Wish[]; available: number | null; today: string }) {
  return (
    <ul className="rise grid grid-cols-2 gap-3">
      {wishes.map((w, i) => <WishCard key={w.id} wish={w} available={available} today={today} wide={i === 0 && (w.priority === "alta" || wishes.length % 2 === 1)} />)}
    </ul>
  );
}
