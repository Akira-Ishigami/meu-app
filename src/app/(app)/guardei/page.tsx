import type { Metadata } from "next";
import Form from "next/form";
import { ActionButton } from "@/components/actions";
import { EditMark, FormSheet } from "@/components/form-sheet";
import { PhotoInput } from "@/components/photo-input";
import { Empty, Field, List, PageHeader } from "@/components/ui";
import { formatTimestamp } from "@/lib/dates";
import { requireUser, unwrap } from "@/lib/supabase/server";
import { normalizeSearch } from "@/lib/text";
import { act } from "@/lib/offline/act";

export const metadata: Metadata = { title: "Onde guardei" };

type Place = { id: string; item: string; location: string; photo_id: string | null; updated_at: string };

function PlaceFields({ place }: { place?: Place }) {
  return (
    <>
      <Field label="O que você guardou"><input name="item" required maxLength={200} placeholder="Passaporte" defaultValue={place?.item} autoFocus={!place} /></Field>
      <Field label="Onde está"><input name="location" required maxLength={500} placeholder="Gaveta de cima do escritório" defaultValue={place?.location} /></Field>
      <PhotoInput label="Tirar foto do lugar" photoId={place?.photo_id} />
    </>
  );
}

export default async function PlacesPage({ searchParams }: PageProps<"/guardei">) {
  const { q: raw } = await searchParams;
  const q = typeof raw === "string" ? raw : "";
  const words = normalizeSearch(q).split(/\s+/).filter(Boolean);
  const supabase = await requireUser();
  const all = unwrap(await supabase.from("places").select("id, item, location, photo_id, updated_at").is("archived_at", null)
    .order("updated_at", { ascending: false }).limit(1000).returns<Place[]>()) ?? [];
  const places = all.filter((p) => words.every((w) => normalizeSearch(`${p.item} ${p.location}`).includes(w)));

  return (
    <>
      <PageHeader title="Onde guardei">
        <FormSheet title="Guardei uma coisa" trigger="Guardei" action={act("savePlace", null)}><PlaceFields /></FormSheet>
      </PageHeader>
      <Form action="/guardei" className="mb-5 flex gap-2" role="search">
        <input key={q} type="search" name="q" defaultValue={q} placeholder="O que você procura?" aria-label="Buscar objeto" />
        <button className="btn btn-quiet">Buscar</button>
      </Form>
      {places.length ? (
        <List>
          {places.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <FormSheet title="Mudou de lugar?" action={act("savePlace", p.id)} triggerClassName="flex min-w-0 flex-1 items-center gap-3 text-left" trigger={
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element -- foto privada, sem otimização no servidor */}
                  {p.photo_id && <img src={`/api/fotos/${p.photo_id}`} alt="" loading="lazy" className="size-14 shrink-0 rounded-lg object-cover" />}
                  <span className="min-w-0">
                    <span className="block font-medium break-words">{p.item}<EditMark /></span>
                    <span className="block break-words">{p.location}</span>
                    <span className="block text-sm text-soft">{formatTimestamp(p.updated_at)}</span>
                  </span>
                </>
              }><PlaceFields place={p} /></FormSheet>
              <ActionButton action={act("archiveItem", "places", p.id, true)}>Arquivar</ActionButton>
            </li>
          ))}
        </List>
      ) : <Empty>{words.length ? `Nada registrado sobre "${q}".` : "Guardou um documento ou uma chave reserva? Registre aqui e nunca mais procure."}</Empty>}
    </>
  );
}
