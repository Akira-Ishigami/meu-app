import type { Theme } from "@/data/temas";
import { BOOKS, findBook } from "./bible";
import { normalizeSearch } from "./text";

/** Capítulo: título do salmo, quando existe, e versículos em ordem. */
export type Chapter = { t?: string; v: string[] };

export const BIBLE_CREDIT = {
  text: "Bíblia Livre, © 2018 Diego Santos, Mario Sérgio e Marco Teles. Licença Creative Commons Atribuição 3.0 Brasil. Aqui sem as notas de rodapé.",
  license: "https://creativecommons.org/licenses/by/3.0/br/",
};

/** Livros de 1 a 66. Cada um é carregado só quando alguém abre. */
export const loadBook = async (book: number): Promise<Chapter[]> => (await import(`@/data/biblia/${book}.json`)).default;

type Verse = { book: number; chapter: number; verse: number; text: string; search: string };
let index: Promise<Verse[]> | undefined;

const loadIndex = () =>
  (index ??= Promise.all(BOOKS.map((_, i) => loadBook(i + 1))).then((books) =>
    books.flatMap((chapters, b) => chapters.flatMap((c, n) =>
      c.v.map((text, v) => ({ book: b + 1, chapter: n + 1, verse: v + 1, text, search: normalizeSearch(text) }))))));

/** Versículos que contêm todas as palavras, sem ligar para acentos. */
export async function searchVerses(query: string, limit: number) {
  const words = normalizeSearch(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!words.length) return { total: 0, verses: [] };
  const all = await loadIndex();
  // Palavra inteira, no singular ou no plural: "fé" não traz "fez". Se ela não existir assim, vale o começo: "alegr".
  const patterns = words.map((w) => {
    const whole = pattern(`${w}s?`);
    return all.some((v) => whole.test(v.search)) ? whole : pattern(w, true);
  });
  const found = all.filter((v) => patterns.every((p) => p.test(v.search)));
  return { total: found.length, verses: found.slice(0, limit) };
}

// "fê-lo", de fazer, não é fé.
const pattern = (word: string, open = false) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${word})${open ? "" : "(?![\\p{L}\\p{N}]|-l[oa])"}`, "u");

// Salmos, Provérbios e Novo Testamento vêm antes: falam mais direto com quem busca por um assunto.
const themeOrder = (book: number) => (book === 19 ? 0 : book === 20 ? 1 : book >= 40 ? 2 : 3);

/** Versículos de uma palavra-chave: primeiro os escolhidos, depois todos os que têm uma das palavras dela. */
export async function themeVerses({ terms, start }: Theme, limit: number) {
  const all = await loadIndex();
  const patterns = terms.map((t) => pattern(normalizeSearch(t.replace("*", "")), t.endsWith("*")));
  const chosen = (await Promise.all(start.map(parseReference))).flatMap((r) =>
    all.find((v) => r && v.book === r.book && v.chapter === r.chapter && v.verse === r.verse) ?? []);
  const others = all.filter((v) => !chosen.includes(v) && patterns.some((p) => p.test(v.search)))
    .sort((a, b) => themeOrder(a.book) - themeOrder(b.book));
  return { total: chosen.length + others.length, verses: [...chosen, ...others].slice(0, limit) };
}

/** "João 3:16", "salmos 23" ou "1 co 13" viram uma referência. Devolve null se não existir. */
export async function parseReference(query: string) {
  const match = query.trim().match(/^(.+?)\s+(\d{1,3})(?:\s*[:.,]\s*(\d{1,3}))?$/);
  if (!match) return null;
  const book = findBook(match[1]);
  const chapter = Number(match[2]);
  const verse = match[3] ? Number(match[3]) : undefined;
  const verses = book && (await loadBook(book))[chapter - 1]?.v;
  return verses && (!verse || (verse >= 1 && verse <= verses.length)) ? { book, chapter, verse } : null;
}
