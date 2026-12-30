"use client";

import { useEffect, useRef, useState } from "react";
import { compressPhoto } from "@/lib/compress";
import { moneyInput } from "@/lib/money";
import { act } from "@/lib/offline/act";
import { linkIn, nameFromLink, storeName } from "@/lib/product";
import { readSent, storeButton } from "@/lib/store-button";
import type { Wish } from "@/lib/wishes";
import { FormSheet } from "./form-sheet";
import { CategorySelect, MoneyField } from "./money-fields";
import { PhotoInput } from "./photo-input";
import { Field } from "./ui";

export const PRIORITY = { alta: "Quero muito", media: "Quero", baixa: "Um dia, quem sabe" };

type Found = { name: string; price_cents: number | null; photo?: string; blocked?: boolean };
async function ask(body: { link?: string; image?: string }): Promise<Found> {
  const response = await fetch("/api/desejos/link", { method: "POST", headers: { "x-meu-dia": "1", "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => { throw new Error("Sem internet para abrir a loja. Preencha à mão."); });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error ?? "A loja não respondeu. Preencha à mão.");
  return data;
}
const shrink = async (photo?: string) => (photo ? compressPhoto(await (await fetch(photo)).blob()).catch(() => "") : "");

type Start = { link: string; name: string; price_cents: number | null; photo: string; image?: string };

export function WishFields({ wish, start }: { wish?: Wish; start?: Start }) {
  const link = useRef<HTMLInputElement>(null);
  // O que o app preencheu pode ser trocado por outro link. O que a pessoa escreveu, não.
  const filled = useRef({ name: start?.name ?? "", price: moneyInput(start?.price_cents), photo: start?.photo ?? "" });
  const asked = useRef("");
  const [photo, setPhoto] = useState({ data: start?.photo ?? "", key: 0 });
  const [state, setState] = useState<{ busy?: boolean; text?: string }>({});

  async function pull() {
    const field = link.current!;
    const url = linkIn(field.value);
    if (!url) return setState({ text: "Cole o link do produto na loja." });
    field.value = url;
    asked.current = url;
    setState({ busy: true, text: "Abrindo a loja..." });
    try {
      const found = await ask({ link: url });
      const picture = await shrink(found.photo);
      // Colou outro link enquanto este carregava, ou fechou.
      if (asked.current !== url || !field.isConnected) return;
      const input = (name: string) => field.form!.elements.namedItem(name) as HTMLInputElement;
      const [name, price] = [input("name"), input("price_cents")];
      if (found.name && (!name.value || name.value === filled.current.name)) name.value = filled.current.name = found.name;
      const value = moneyInput(found.price_cents);
      // Sem valor novo, o do link anterior também sai: seria de outro produto.
      if (wish ? value : !price.value || price.value === filled.current.price) price.value = filled.current.price = value;
      const chosen = input("photo").value;
      if (!wish?.photo_id && (!chosen || chosen === filled.current.photo) && chosen !== picture) {
        filled.current.photo = picture;
        setPhoto((p) => ({ data: picture, key: p.key + 1 }));
      }
      const missing = [!found.price_cents && "o preço", !picture && !wish?.photo_id && "a foto"].filter(Boolean).join(" e ");
      setState({ text: found.blocked ? `${storeName(url)} não deixa o app abrir a página${found.name ? ". Peguei o nome pelo link" : ""}. Complete à mão ou, no computador, use o botão do fim da tela Desejos.`
        : missing ? `A loja não informou ${missing}.` : "Pronto. Confira antes de salvar: o preço pode mudar no Pix ou no cartão." });
    } catch (e) { if (asked.current === url) setState({ text: (e as Error).message }); }
  }

  // Veio do botão da loja sem a foto: tenta pelo endereço dela.
  const image = start && !start.photo ? start.image : "";
  useEffect(() => {
    if (!image) return;
    let gone = false;
    ask({ image }).then((f) => shrink(f.photo)).then((data) => { if (!data || gone) return; filled.current.photo = data; setPhoto((p) => ({ data, key: p.key + 1 })); }).catch(() => {});
    return () => { gone = true; };
  }, [image]);

  return (
    <>
      <div className="grid gap-1.5">
        <Field label="Link da loja (opcional)">
          <span className="flex gap-2">
            <input ref={link} name="link" inputMode="url" autoCapitalize="off" autoComplete="off" maxLength={2000} placeholder="Cole aqui para puxar os dados" defaultValue={wish?.link ?? start?.link}
              onPaste={() => setTimeout(() => { if (linkIn(link.current?.value ?? "")) void pull(); })}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void pull(); } }} className="min-w-0 flex-1" />
            <button type="button" onClick={pull} disabled={state.busy} className="btn shrink-0 border border-line text-ink">{state.busy ? "Puxando..." : "Puxar"}</button>
          </span>
        </Field>
        <p role="status" className="text-sm text-soft empty:hidden">{state.text}</p>
      </div>
      <Field label="O que você quer comprar"><input name="name" required maxLength={200} placeholder="Fone, tênis, geladeira" defaultValue={wish?.name ?? start?.name} /></Field>
      <div className="grid grid-cols-2 gap-4">
        <MoneyField name="price_cents" label="Preço, se souber (R$)" cents={wish?.price_cents ?? start?.price_cents} />
        <Field label="O quanto quer">
          <select name="priority" defaultValue={wish?.priority ?? "media"}>
            {Object.entries(PRIORITY).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Categoria do gasto"><CategorySelect value={wish?.category ?? "compras"} /></Field>
      <PhotoInput key={photo.key} label="Adicionar foto" photoId={wish?.photo_id} start={photo.data} />
    </>
  );
}

/** Abre o formulário já preenchido quando a pessoa vem do botão da loja. */
export function WishFromStore() {
  const [start, setStart] = useState<Start>();
  useEffect(() => {
    const read = () => {
      const sent = readSent(location.hash);
      if (!sent) return;
      history.replaceState(history.state, "", location.pathname);
      setStart({ link: sent.link, name: sent.product?.name ?? nameFromLink(sent.link), price_cents: sent.product?.price_cents ?? null, photo: sent.photo, image: sent.product?.image });
    };
    // Depois da primeira pintura, para a tela já estar pronta por baixo.
    const timer = setTimeout(read);
    addEventListener("hashchange", read);
    return () => { clearTimeout(timer); removeEventListener("hashchange", read); };
  }, []);
  return start && <FormSheet key={start.link} title="Novo desejo" trigger="" triggerClassName="hidden" startOpen action={act("saveWish", null)}><WishFields start={start} /></FormSheet>;
}

/** Para lojas que barram robôs. Só no computador, onde dá para arrastar até os favoritos. */
export function StoreButton() {
  const link = useRef<HTMLAnchorElement>(null);
  // O React não aceita endereço javascript: em href.
  useEffect(() => link.current?.setAttribute("href", storeButton(location.origin)), []);
  return (
    <details className="mt-6 hidden rounded-2xl border border-line p-4 md:block">
      <summary className="cursor-pointer">Puxar da Pichau e de outras lojas com um clique</summary>
      <ol className="mt-3 grid list-decimal gap-2 pl-5 text-soft">
        <li>Mostre a barra de favoritos do navegador (Ctrl + Shift + B).</li>
        <li>Arraste este botão até ela: <a ref={link} onClick={(e) => e.preventDefault()} className="ml-1 inline-flex min-h-10 cursor-grab items-center rounded-lg border border-line px-3 text-ink">Guardar no Meu Dia</a></li>
        <li>Na página do produto, clique nele. O Meu Dia abre com nome, preço e foto, e você só confere e salva.</li>
      </ol>
    </details>
  );
}
