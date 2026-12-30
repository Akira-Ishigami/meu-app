import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BibleCredit } from "@/components/bible-credit";
import { BibleGo } from "@/components/bible-go";
import { BibleReader } from "@/components/bible-reader";
import { CheckToggle } from "@/components/actions";
import { PageNotes } from "@/components/page-notes";
import { SwipeNav } from "@/components/swipe";
import { PageHeader } from "@/components/ui";
import { bookFromSlug, BOOKS, chapterHref, neighbor, pageNoteId, passageChapters } from "@/lib/bible";
import { loadBook } from "@/lib/bible-text";
import { nowLocal } from "@/lib/dates";
import { getReading } from "@/lib/queries";
import { requireUser, unwrap } from "@/lib/supabase/server";
import { act } from "@/lib/offline/act";
import type { Note } from "@/lib/types";

type Props = PageProps<"/biblia/[livro]/[capitulo]">;

async function readParams({ params }: Props) {
  const { livro, capitulo } = await params;
  const book = bookFromSlug(livro);
  const chapter = /^\d{1,3}$/.test(capitulo) ? Number(capitulo) : 0;
  if (!book || chapter < 1 || chapter > BOOKS[book - 1][1]) notFound();
  return { book, chapter, title: `${BOOKS[book - 1][0]} ${chapter}` };
}

export const generateMetadata = async (props: Props): Promise<Metadata> => ({ title: (await readParams(props)).title });

export default async function ChapterPage(props: Props) {
  const { book, chapter, title } = await readParams(props);
  const supabase = await requireUser();
  const [chapters, markResult, reading, noteResult] = await Promise.all([
    loadBook(book),
    supabase.from("bible_marks").select("verse").eq("book", book).eq("chapter", chapter).is("archived_at", null).returns<{ verse: number }[]>(),
    getReading(nowLocal().date),
    supabase.from("notes").select("id, title, content, tags, photo_id, archived_at, updated_at").eq("id", pageNoteId(book, chapter)).maybeSingle<Note>(),
  ]);
  const note = unwrap(noteResult) ?? undefined;
  const { t, v } = chapters[chapter - 1];
  const [previous, next] = [neighbor(book, chapter, -1), neighbor(book, chapter, 1)];
  const label = (p: { book: number; chapter: number }) => `${BOOKS[p.book - 1][0]} ${p.chapter}`;
  const href = (p: { book: number; chapter: number } | null) => p && chapterHref(p.book, p.chapter);
  // O aviso de leitura feita aparece no último capítulo da leitura do dia.
  const today = reading?.current;
  const last = today && passageChapters(today.passages).at(-1);
  const endsToday = last?.book === book && last.chapter === chapter;

  return (
    <>
      <PageHeader title={title}><Link href="/biblia" className="btn btn-quiet border border-line">Livros</Link></PageHeader>
      <BibleGo key={title} book={book} chapter={chapter} here />
      <div className="-mx-5 overflow-x-clip px-3 md:px-5">
        <SwipeNav previous={href(previous)} next={href(next)} top>
          <PageNotes key={`${title} ${note?.archived_at ? "arquivada" : ""}`} title={title} book={book} chapter={chapter} note={note}>
            <BibleReader key={title} title={title} book={book} chapter={chapter} heading={t} verses={v} marked={(unwrap(markResult) ?? []).map((m) => m.verse)} />
          </PageNotes>
        </SwipeNav>
      </div>
      {today && endsToday && (
        <div className="mt-8 flex items-center gap-4 rounded-2xl bg-surface p-4">
          <CheckToggle checked={Boolean(today.read_at)} label={`Marcar como lido: ${today.passages}`} action={act("setDayRead", today.id)} />
          <p>{today.read_at ? "Leitura de hoje feita" : "Terminou a leitura de hoje?"}<span className="block text-sm text-soft">{today.passages}</span></p>
        </div>
      )}
      <nav aria-label="Capítulos" className="mt-8 grid grid-cols-2 gap-3">
        {previous ? <Link href={href(previous)!} className="btn min-h-13 border border-line text-center">{label(previous)}</Link> : <span />}
        {next && <Link href={href(next)!} className="btn btn-primary min-h-13 text-center">{label(next)}</Link>}
      </nav>
      <BibleCredit />
    </>
  );
}
