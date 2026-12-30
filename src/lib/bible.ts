import { normalizeSearch } from "./text";

// Livros e capítulos. O texto fica em src/data/biblia, um arquivo por livro.
export const BOOKS: [name: string, chapters: number][] = [
  ["Gênesis", 50], ["Êxodo", 40], ["Levítico", 27], ["Números", 36], ["Deuteronômio", 34],
  ["Josué", 24], ["Juízes", 21], ["Rute", 4], ["1 Samuel", 31], ["2 Samuel", 24],
  ["1 Reis", 22], ["2 Reis", 25], ["1 Crônicas", 29], ["2 Crônicas", 36], ["Esdras", 10],
  ["Neemias", 13], ["Ester", 10], ["Jó", 42], ["Salmos", 150], ["Provérbios", 31],
  ["Eclesiastes", 12], ["Cânticos", 8], ["Isaías", 66], ["Jeremias", 52], ["Lamentações", 5],
  ["Ezequiel", 48], ["Daniel", 12], ["Oseias", 14], ["Joel", 3], ["Amós", 9],
  ["Obadias", 1], ["Jonas", 4], ["Miqueias", 7], ["Naum", 3], ["Habacuque", 3],
  ["Sofonias", 3], ["Ageu", 2], ["Zacarias", 14], ["Malaquias", 4],
  ["Mateus", 28], ["Marcos", 16], ["Lucas", 24], ["João", 21], ["Atos", 28],
  ["Romanos", 16], ["1 Coríntios", 16], ["2 Coríntios", 13], ["Gálatas", 6], ["Efésios", 6],
  ["Filipenses", 4], ["Colossenses", 4], ["1 Tessalonicenses", 5], ["2 Tessalonicenses", 3],
  ["1 Timóteo", 6], ["2 Timóteo", 4], ["Tito", 3], ["Filemom", 1], ["Hebreus", 13],
  ["Tiago", 5], ["1 Pedro", 5], ["2 Pedro", 3], ["1 João", 5], ["2 João", 1],
  ["3 João", 1], ["Judas", 1], ["Apocalipse", 22],
];

export const OLD_TESTAMENT_BOOKS = 39;

export const PLANS = {
  biblia_1_ano: { name: "Bíblia em 1 ano", days: 365, books: BOOKS },
  nt_90_dias: { name: "Novo Testamento em 90 dias", days: 90, books: BOOKS.slice(OLD_TESTAMENT_BOOKS) },
} as const;

export type PlanKey = keyof typeof PLANS;

/** Divide os capítulos em ordem, o mais igualmente possível, um texto por dia. */
export function buildPlan(key: PlanKey): string[] {
  const { days, books } = PLANS[key];
  const chapters = books.flatMap(([book, count]) =>
    Array.from({ length: count }, (_, i) => ({ book, chapter: i + 1 })),
  );
  return Array.from({ length: days }, (_, day) => {
    const slice = chapters.slice(
      Math.floor((day * chapters.length) / days),
      Math.floor(((day + 1) * chapters.length) / days),
    );
    const ranges: { book: string; from: number; to: number }[] = [];
    for (const { book, chapter } of slice) {
      const last = ranges.at(-1);
      if (last?.book === book) last.to = chapter;
      else ranges.push({ book, from: chapter, to: chapter });
    }
    return ranges
      .map(({ book, from, to }) => `${book} ${from === to ? from : `${from}-${to}`}`)
      .join("; ");
  });
}

export const bookSlug = (book: number) => normalizeSearch(BOOKS[book - 1][0]).replace(/ /g, "-");
const SLUGS = BOOKS.map((_, i) => bookSlug(i + 1));

export const bookFromSlug = (slug: string) => SLUGS.indexOf(slug) + 1 || null;

/** Aceita o nome inteiro ou o começo dele, sem acento: "jo" é Jó, "joao" é João, "1 co" é 1 Coríntios. */
export function findBook(text: string): number | null {
  const wanted = normalizeSearch(text).replace(/^([123])\s*/, "$1 ").replace(/\s+/g, "-");
  return wanted ? bookFromSlug(wanted) ?? (SLUGS.findIndex((s) => s.startsWith(wanted)) + 1 || null) : null;
}

export const chapterHref = (book: number, chapter: number, verse?: number) =>
  `/biblia/${bookSlug(book)}/${chapter}${verse ? `#v${verse}` : ""}`;

// Cada capítulo tem uma folha fixa no caderno: o id sai do livro e do capítulo.
// Assim o celular e o computador, mesmo sem internet, escrevem na mesma folha.
const PAGE_ID = "b1b11a00-0000-4000-8000-0000000";
export const pageNoteId = (book: number, chapter: number) => `${PAGE_ID}${String(book).padStart(2, "0")}${String(chapter).padStart(3, "0")}`;
export const PAGE_NOTES = { first: pageNoteId(0, 0), last: pageNoteId(99, 999) };
export function pageOfNote(id: string): { book: number; chapter: number } | null {
  const [book, chapter] = id.startsWith(PAGE_ID) ? [Number(id.slice(-5, -3)), Number(id.slice(-3))] : [0, 0];
  return book >= 1 && book <= BOOKS.length && chapter >= 1 && chapter <= BOOKS[book - 1][1] ? { book, chapter } : null;
}
/** Página só marcada, sem nada escrito, não aparece como folha do caderno. */
export const WRITTEN = `content.neq.,photo_id.not.is.null,id.lt.${PAGE_NOTES.first},id.gt.${PAGE_NOTES.last}`;
export const PAGE_MARK = "página marcada";

/** Capítulo vizinho, passando de um livro para o outro. */
export function neighbor(book: number, chapter: number, step: 1 | -1): { book: number; chapter: number } | null {
  const target = chapter + step;
  if (target >= 1 && target <= BOOKS[book - 1][1]) return { book, chapter: target };
  const other = book + step;
  if (other < 1 || other > BOOKS.length) return null;
  return { book: other, chapter: step === 1 ? 1 : BOOKS[other - 1][1] };
}

/** "Gênesis 1-3; Êxodo 1" vira a lista de capítulos do dia. */
export const passageChapters = (passages: string) =>
  passages.split("; ").flatMap((part) => {
    const [, name, from, to] = part.match(/^(.+) (\d+)(?:-(\d+))?$/) ?? [];
    const book = name ? BOOKS.findIndex(([n]) => n === name) + 1 : 0;
    return book ? Array.from({ length: Number(to ?? from) - Number(from) + 1 }, (_, i) => ({ book, chapter: Number(from) + i })) : [];
  });

export function passageHref(passages: string) {
  const [first] = passageChapters(passages);
  return first ? chapterHref(first.book, first.chapter) : "/biblia";
}
