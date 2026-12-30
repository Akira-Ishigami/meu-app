import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DailyWordButton } from "@/components/daily-word";
import { BibleCredit } from "@/components/bible-credit";
import { BibleGo } from "@/components/bible-go";
import { BibleShelf } from "@/components/bible-shelf";
import { BibleThemes } from "@/components/bible-themes";
import { FormSheet } from "@/components/form-sheet";
import { ReadButton } from "@/components/read-button";
import { Empty, Field, List, PageHeader } from "@/components/ui";
import { BOOKS, chapterHref, PAGE_MARK, PAGE_NOTES, pageOfNote, passageChapters } from "@/lib/bible";
import { THEMES } from "@/data/temas";
import { loadBook, parseReference, searchVerses, themeVerses } from "@/lib/bible-text";
import { hhmm, nowLocal } from "@/lib/dates";
import { getReading, type ReadingState } from "@/lib/queries";
import { requireUser, unwrap } from "@/lib/supabase/server";
import { act } from "@/lib/offline/act";

export const metadata: Metadata = { title: "Bíblia" };

const LIMIT = 50;

type Place = { book: number; chapter: number };
type Hour = { time: string; active: boolean };

/** Leitura do dia: o texto, um botão por capítulo e o andamento do plano. */
function TodayReading({ reading, place, hour }: { reading: ReadingState; place: Place | null; hour: Hour | null }) {
  const { plan, days, current, late, readCount } = reading;
  const chapters = current ? passageChapters(current.passages) : [];
  // Mostra o nome do livro quando a leitura do dia passa por mais de um.
  const many = new Set(chapters.map((c) => c.book)).size > 1;
  return (
    <section className="rounded-3xl bg-accent p-5 text-ground">
      <h2 className="text-sm font-medium">{current ? `Leitura de hoje, dia ${current.day_number} de ${days.length}` : plan.name}</h2>
      <p className="mt-1 font-display text-[clamp(1.9rem,10vw,2.6rem)] leading-tight font-semibold tracking-tight break-words">{current?.passages ?? "Plano concluído"}</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {chapters.map(({ book, chapter }) => {
          const here = place?.book === book && place.chapter === chapter;
          return (
            <li key={`${book}-${chapter}`}>
              <Link href={chapterHref(book, chapter)} aria-label={`Ler ${BOOKS[book - 1][0]} ${chapter}${here ? ", você parou aqui" : ""}`}
                className={`press grid min-h-12 min-w-14 place-items-center rounded-xl px-3 font-display text-lg font-semibold tabular-nums ${here ? "bg-ground text-ink" : "border border-ground/40"}`}>
                {many ? `${BOOKS[book - 1][0]} ${chapter}` : chapter}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-ground/20" role="progressbar" aria-label="Progresso do plano" aria-valuenow={readCount} aria-valuemin={0} aria-valuemax={days.length}>
        <div className="h-full bg-ground" style={{ width: `${(readCount / days.length) * 100}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Link href="/lembretes/leitura" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">
          {readCount} de {days.length} dias{late > 0 && `, ${late} em atraso`}
        </Link>
        {current && <ReadButton done={Boolean(current.read_at)} action={act("setDayRead", current.id)} />}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 border-t border-ground/20 pt-2">
        <p>{hour?.active ? <>Hora de ler: <strong className="font-semibold tabular-nums">{hhmm(hour.time)}</strong></> : "Sem hora marcada para ler"}</p>
        <FormSheet title="Hora de ler" trigger={hour?.active ? "Mudar hora" : "Escolher hora"} triggerClassName="min-h-11 text-sm underline underline-offset-4" action={act("saveReadingTime")}>
          <Field label="Ler todo dia às"><input type="time" name="time" required defaultValue={hour ? hhmm(hour.time) : "21:00"} /></Field>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="active" defaultChecked={hour?.active ?? true} className="size-5 accent-accent" />Avisar neste horário</label>
        </FormSheet>
      </div>
    </section>
  );
}

const VerseLink = ({ book, chapter, verse, text }: { book: number; chapter: number; verse: number; text: string }) => (
  <li>
    <Link href={chapterHref(book, chapter, verse)} prefetch={false} className="block py-3">
      <span className="block text-sm text-accent">{BOOKS[book - 1][0]} {chapter}:{verse}</span>
      <span className="mt-0.5 block">{text}</span>
    </Link>
  </li>
);

const PageLink = ({ book, chapter, marked, content }: { book: number; chapter: number; marked: boolean; content: string }) => (
  <li>
    <Link href={chapterHref(book, chapter)} prefetch={false} className="block py-3">
      <span className="flex justify-between gap-3"><span className="font-medium">{BOOKS[book - 1][0]} {chapter}</span>{marked && <span className="text-sm text-accent">Página marcada</span>}</span>
      {content && <span className="mt-0.5 line-clamp-2 text-soft">{content}</span>}
    </Link>
  </li>
);

export default async function BiblePage({ searchParams }: PageProps<"/biblia">) {
  const { q: raw, tema } = await searchParams;
  const q = typeof raw === "string" ? raw.trim().slice(0, 200) : "";
  const theme = q ? undefined : THEMES.find((t) => t.slug === tema);
  const reference = q ? await parseReference(q) : null;
  if (reference) redirect(chapterHref(reference.book, reference.chapter, reference.verse));

  const supabase = await requireUser();
  const [placeResult, markResult, reading, results, hourResult, pageResult] = await Promise.all([
    supabase.from("bible_places").select("book, chapter").maybeSingle<Place>(),
    supabase.from("bible_marks").select("book, chapter, verse").is("archived_at", null).order("updated_at", { ascending: false }).limit(200)
      .returns<{ book: number; chapter: number; verse: number }[]>(),
    getReading(nowLocal().date),
    q ? searchVerses(q, LIMIT) : theme ? themeVerses(theme, LIMIT) : null,
    supabase.from("reminders").select("time, active").is("archived_at", null).eq("kind", "leitura_biblica").eq("frequency", "diaria").order("created_at").limit(1).maybeSingle<Hour>(),
    supabase.from("notes").select("id, content, tags").is("archived_at", null).gte("id", PAGE_NOTES.first).lte("id", PAGE_NOTES.last)
      .order("updated_at", { ascending: false }).limit(200).returns<{ id: string; content: string; tags: string[] }[]>(),
  ]);
  const place = unwrap(placeResult);
  const marks = await Promise.all((unwrap(markResult) ?? []).map(async (m) => ({ ...m, text: (await loadBook(m.book))[m.chapter - 1]?.v[m.verse - 1] ?? "" })));
  const pages = (unwrap(pageResult) ?? []).flatMap(({ id, content, tags }) => {
    const page = pageOfNote(id);
    const marked = tags.includes(PAGE_MARK);
    return page && (marked || content) ? [{ ...page, marked, content }] : [];
  });

  const start = place ?? { book: 1, chapter: 1 };
  const opening = (await loadBook(start.book))[start.chapter - 1]?.v[0] ?? "";
  const read: Record<number, number[]> = {};
  for (const day of reading?.days ?? []) {
    if (day.read_at) for (const { book, chapter } of passageChapters(day.passages)) (read[book] ??= []).push(chapter);
  }

  return (
    <>
      <PageHeader title="Bíblia"><DailyWordButton className="btn btn-quiet border border-line">Palavra do dia</DailyWordButton></PageHeader>
      <Form action="/biblia" className="mb-3 flex gap-2" role="search">
        <input key={q} type="search" name="q" defaultValue={q} placeholder="João 3:16 ou uma palavra" aria-label="Buscar na Bíblia" />
        <button className="btn btn-quiet">Buscar</button>
      </Form>
      <BibleGo book={start.book} chapter={start.chapter} />
      <BibleThemes current={theme?.slug} />

      {results ? (
        <section>
          <h2 className="mb-2 text-soft">
            {theme ? `${theme.name}: ${results.total.toLocaleString("pt-BR")} versículos${results.total > LIMIT ? `. Mostrando os ${LIMIT} primeiros` : ""}` : results.total === 0 ? `Nenhum versículo com "${q}".` : `${results.total.toLocaleString("pt-BR")} ${results.total === 1 ? "versículo" : "versículos"} com "${q}"${results.total > LIMIT ? `. Mostrando os ${LIMIT} primeiros` : ""}`}
          </h2>
          {results.verses.length > 0 && <List>{results.verses.map((v) => <VerseLink key={`${v.book}-${v.chapter}-${v.verse}`} {...v} />)}</List>}
          <Link href="/biblia" className="btn btn-quiet mt-4 border border-line">Ver os livros</Link>
        </section>
      ) : (
        <>
          {reading && <TodayReading reading={reading} place={place} hour={unwrap(hourResult)} />}
          {!(reading?.current && place && passageChapters(reading.current.passages).some((c) => c.book === place.book && c.chapter === place.chapter)) && (
            <Link href={place ? chapterHref(place.book, place.chapter) : chapterHref(1, 1)} className={`press block rounded-3xl p-5 ${reading ? "mt-3 bg-surface" : "bg-accent text-ground"}`}>
              <span className={`block text-sm font-medium ${reading ? "text-soft" : ""}`}>{place ? "Continuar de onde parou" : "Começar a ler"}</span>
              <span className="mt-1 block font-display text-2xl font-semibold">{BOOKS[start.book - 1][0]} {start.chapter}</span>
              <span className={`mt-1 line-clamp-2 ${reading ? "text-soft" : ""}`}>{opening}</span>
            </Link>
          )}
          <BibleShelf read={read} place={place} marks={marks.length + pages.length}>
            {pages.length > 0 && <List>{pages.map((p) => <PageLink key={`${p.book}-${p.chapter}`} {...p} />)}</List>}
            {marks.length ? <List>{marks.map((m) => <VerseLink key={`${m.book}-${m.chapter}-${m.verse}`} {...m} />)}</List>
              : !pages.length && <Empty>Durante a leitura, marque a página, escreva sobre ela ou toque em um versículo. Tudo aparece aqui.</Empty>}
          </BibleShelf>
        </>
      )}
      <BibleCredit />
    </>
  );
}
