"use server";

import { BOOKS, PAGE_MARK, pageNoteId } from "@/lib/bible";
import { loadBook } from "@/lib/bible-text";
import { requireUser } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";
import { done, fail } from "./shared";

const exists = (book: number, chapter: number) =>
  Number.isInteger(book) && Number.isInteger(chapter) && chapter >= 1 && chapter <= (BOOKS[book - 1]?.[1] ?? 0);

/** Guarda onde a leitura parou. Não atualiza a tela, para não interromper quem está lendo. */
export async function savePosition(book: number, chapter: number): Promise<void> {
  if (!exists(book, chapter)) return;
  const supabase = await requireUser();
  const { error } = await supabase.from("bible_places").upsert({ book, chapter }, { onConflict: "user_id" });
  if (error) fail(error);
}

/** Marca ou desmarca um versículo. */
export async function setVerseMarked(book: number, chapter: number, verse: number, marked: boolean): Promise<ActionResult> {
  if (!exists(book, chapter) || !(await loadBook(book))[chapter - 1].v[verse - 1]) return { error: "Versículo não encontrado." };
  const supabase = await requireUser();
  const { error } = await supabase.from("bible_marks").upsert(
    { book, chapter, verse, archived_at: marked ? null : new Date().toISOString() },
    { onConflict: "user_id,book,chapter,verse" },
  );
  return error ? fail(error) : done();
}

/** Põe ou tira o marca-página. Ele é uma etiqueta na folha do capítulo; o que está escrito nela não muda. */
export async function setPageMarked(book: number, chapter: number, marked: boolean): Promise<ActionResult> {
  if (!exists(book, chapter)) return { error: "Página não encontrada." };
  const supabase = await requireUser();
  const id = pageNoteId(book, chapter);
  const { data: note, error } = await supabase.from("notes").select("tags").eq("id", id).maybeSingle<{ tags: string[] }>();
  if (error) return fail(error);
  if (!note && !marked) return done();
  const tags = [...(note?.tags ?? ["bíblia"]).filter((t) => t !== PAGE_MARK), ...(marked ? [PAGE_MARK] : [])];
  const saved = note ? await supabase.from("notes").update({ tags, ...(marked && { archived_at: null }) }).eq("id", id)
    : await supabase.from("notes").insert({ id, title: `${BOOKS[book - 1][0]} ${chapter}`, tags });
  return saved.error ? fail(saved.error) : done();
}

/** O que já está marcado no trecho da palavra do dia. */
export async function readMarks(book: number, chapter: number, verses: number[]): Promise<{ text: boolean; page: boolean }> {
  if (!exists(book, chapter)) return { text: false, page: false };
  const supabase = await requireUser();
  const [marks, note] = await Promise.all([
    supabase.from("bible_marks").select("verse").eq("book", book).eq("chapter", chapter).in("verse", verses).is("archived_at", null),
    supabase.from("notes").select("tags").eq("id", pageNoteId(book, chapter)).is("archived_at", null).maybeSingle<{ tags: string[] }>(),
  ]);
  return { text: (marks.data?.length ?? 0) === verses.length, page: Boolean(note.data?.tags.includes(PAGE_MARK)) };
}
