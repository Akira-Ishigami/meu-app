import type { Metadata } from "next";
import { ActionButton, CheckToggle } from "@/components/actions";
import { AddItems } from "@/components/add-items";
import { EditMark, FormSheet } from "@/components/form-sheet";
import { Empty, Field, PageHeader } from "@/components/ui";
import { requireUser, unwrap } from "@/lib/supabase/server";
import { act } from "@/lib/offline/act";

export const metadata: Metadata = { title: "Listas" };

type ListRow = { id: string; name: string; list_items: { id: string; text: string; done_at: string | null }[] };

export default async function ListsPage() {
  const supabase = await requireUser();
  const lists = unwrap(await supabase.from("lists").select("id, name, list_items(id, text, done_at)")
    .is("archived_at", null).is("list_items.archived_at", null)
    .order("created_at").order("created_at", { referencedTable: "list_items" }).returns<ListRow[]>()) ?? [];

  return (
    <>
      <PageHeader title="Listas">
        <FormSheet title="Nova lista" trigger="Nova lista" action={act("saveList", null)}>
          <Field label="Nome"><input name="name" required maxLength={100} placeholder="Mercado, viagem, antes de sair" autoFocus /></Field>
        </FormSheet>
      </PageHeader>
      {lists.length ? (
        <div className="grid gap-5">
          {lists.map((list) => {
            const items = [...list.list_items].sort((a, b) => Number(Boolean(a.done_at)) - Number(Boolean(b.done_at)));
            const done = items.filter((i) => i.done_at).length;
            return (
              <section key={list.id} className="rounded-xl bg-surface p-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="sr-only">{list.name}</h2>
                  <div className="min-w-0">
                    <FormSheet title="Mudar o nome" action={act("saveList", list.id)} triggerClassName="min-h-11 text-left font-display text-xl font-semibold break-words" trigger={<>{list.name}<EditMark /></>}>
                      <Field label="Nome"><input name="name" required maxLength={100} defaultValue={list.name} /></Field>
                    </FormSheet>
                  </div>
                  <span className="shrink-0 text-sm text-soft">{done} de {items.length}</span>
                </div>
                <ul className="mt-2">
                  {items.map((i) => (
                    <li key={i.id} className="flex min-h-11 items-center gap-3">
                      <CheckToggle checked={Boolean(i.done_at)} label={i.text} action={act("setItemDone", i.id)} />
                      <FormSheet title="Editar item" action={act("saveItem", i.id)} triggerClassName="min-h-11 min-w-0 flex-1 text-left"
                        trigger={<span className={`break-words ${i.done_at ? "text-soft line-through" : ""}`}>{i.text}<EditMark /></span>}>
                        <Field label="Item"><input name="text" required maxLength={200} defaultValue={i.text} /></Field>
                      </FormSheet>
                      <ActionButton action={act("archiveItem", "list_items", i.id, true)}>Tirar</ActionButton>
                    </li>
                  ))}
                </ul>
                <AddItems listId={list.id} listName={list.name} />
                <div className="mt-2 -ml-3 flex flex-wrap">
                  {done > 0 && <ActionButton action={act("resetList", list.id)}>Desmarcar tudo</ActionButton>}
                  <ActionButton confirm={`Arquivar a lista ${list.name}?`} action={act("archiveItem", "lists", list.id, true)}>Arquivar lista</ActionButton>
                </div>
              </section>
            );
          })}
        </div>
      ) : <Empty>Crie uma lista para o mercado ou para conferir antes de sair de casa: chave, carteira, remédio. Depois é só desmarcar tudo e usar de novo.</Empty>}
    </>
  );
}
