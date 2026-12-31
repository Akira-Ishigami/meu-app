import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { PendingNotes } from "@/components/pending-notes";
import { SwipeNav } from "@/components/swipe";
import { PageHeader } from "@/components/ui";
import { WRITTEN } from "@/lib/bible";
import { formatShort, nowLocal } from "@/lib/dates";
import { requireUser, unwrap } from "@/lib/supabase/server";
import { escapeLike, normalizeSearch } from "@/lib/text";
import type { Note } from "@/lib/types";

export const metadata: Metadata = { title: "Anotações" };

export default async function NotesPage({ searchParams }: PageProps<"/anotacoes">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const archived = params.arquivadas === "1";
  const term = normalizeSearch(q);

  const supabase = await requireUser();
  let query = supabase.from("notes").select("id, title, content, tags, photo_id, archived_at, updated_at").or(WRITTEN)
    .order("updated_at", { ascending: false }).limit(200);
  query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  // Cada palavra precisa aparecer, em qualquer ordem.
  for (const word of term.split(/\s+/).filter(Boolean)) query = query.ilike("search_text", `%${escapeLike(word)}%`);
  const [noteResult, orderResult] = await Promise.all([
    query.returns<Note[]>(),
    // Mesma ordem usada ao folhear: o número da folha é a posição dela no caderno.
    supabase.from("notes").select("id").or(WRITTEN).is("archived_at", null).order("created_at").limit(1000),
  ]);
  const notes = unwrap(noteResult) ?? [];
  const pages = new Map((unwrap(orderResult) ?? []).map((n, i) => [n.id as string, i + 1]));
  const link = "inline-flex min-h-10 items-center hover:text-ink";

  return (
    <>
      <PageHeader title="Caderno">
        <Link href="/anotacoes/nova" className="btn btn-primary">Folha nova</Link>
      </PageHeader>
      <Form action="/anotacoes" className="flex gap-2" role="search">
        {archived && <input type="hidden" name="arquivadas" value="1" />}
        <input key={q} type="search" name="q" defaultValue={q} placeholder="Buscar no caderno" aria-label="Buscar anotações" />
        <button className="btn btn-quiet">Buscar</button>
      </Form>
      <div className="mb-3 flex gap-4 text-sm text-soft">
        <Link className={link} href={archived ? "/anotacoes" : "/anotacoes?arquivadas=1"}>{archived ? "Voltar ao caderno" : "Ver arquivadas"}</Link>
        {term && <Link className={link} href={archived ? "/anotacoes?arquivadas=1" : "/anotacoes"}>Limpar busca</Link>}
      </div>
      <SwipeNav top previous={null} next={!archived && notes[0] ? `/anotacoes/${notes[0].id}` : null}>
        <div className="book">
          <div className="paper">
            <p className="flex h-16 items-end"><span className="on-rule text-[1.75rem]">{archived ? "Folhas arquivadas" : term ? "Folhas encontradas" : "Índice"}</span></p>
            {!archived && !term && <PendingNotes known={[...pages.keys()]} />}
            {notes.length ? (
              <ul>
                {notes.map((note) => {
                  const lines = note.content.split("\n").map((l) => l.trim()).filter(Boolean);
                  const rest = [...(note.title ? lines : lines.slice(1)), ...note.tags.map((t) => `#${t}`)].join(" ");
                  return (
                    <li key={note.id}>
                      <Link href={`/anotacoes/${note.id}`} className="block">
                        {/* Título comprido desce para a segunda linha; o número acompanha a última. */}
                        <span className="on-rule flex items-end gap-2">
                          <span className="line-clamp-2 min-w-0 break-words">{note.title || lines[0]}</span>
                          <span aria-hidden className="mb-2 min-w-4 flex-1 border-b-2 border-dotted border-[var(--paper-soft)] opacity-50" />
                          {pages.has(note.id) && <span className="shrink-0"><span className="sr-only">folha </span>{pages.get(note.id)}</span>}
                        </span>
                        <span className="on-rule flex h-8 justify-between gap-3 text-lg text-[var(--paper-soft)]">
                          <span className="min-w-0 truncate">{rest}</span>
                          <span className="shrink-0">{note.photo_id && "foto, "}{formatShort(nowLocal(new Date(note.updated_at)).date)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="on-rule">{term ? `Nada encontrado para "${q}".` : archived ? "Nenhuma folha arquivada." : "Seu caderno está em branco. Comece uma folha nova."}</p>}
          </div>
        </div>
      </SwipeNav>
    </>
  );
}
