"use server";

import { BOOKS } from "@/lib/bible";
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
