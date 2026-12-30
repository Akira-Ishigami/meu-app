import { WORDS } from "@/data/palavras";
import { BOOKS, chapterHref } from "./bible";
import { loadBook } from "./bible-text";
import { addDays, diffDays } from "./dates";

export type DailyWord = { date: string; word: string; passage: string; verse: string; meaning: string; today: string; href: string; book: number; chapter: number; verses: number[] };

const FIRST_DAY = "2026-12-28";

/** Texto do trecho, sem as marcas de estrofe e a pontuação que ficam soltas fora do capítulo. */
function clean(text: string) {
  const plain = text.replace(/^\(\p{L}+\): /u, "").replace(/ -(?=\p{L})/gu, "-").replace(/[,;]$/, ".");
  const balanced = plain.split("“").length === plain.split("”").length ? plain : plain.replace(/”(?=[^”]*$)/, "");
  const ended = /[.!?”]$/.test(balanced) ? balanced : `${balanced}.`;
  return ended[0].toUpperCase() + ended.slice(1);
}

/** Palavra de cada dia, em ordem. Depois da última, a lista recomeça. */
export async function dailyWord(date: string): Promise<DailyWord> {
  const turn = diffDays(FIRST_DAY, date) % WORDS.length;
  const [passage, word, meaning, today] = WORDS[(turn + WORDS.length) % WORDS.length];
  const [, name, chapter, from, to] = passage.match(/^(.+) (\d+):(\d+)(?:-(\d+))?$/)!;
  const book = BOOKS.findIndex(([n]) => n === name) + 1;
  const numbers = Array.from({ length: Number(to ?? from) - Number(from) + 1 }, (_, i) => Number(from) + i);
  const text = (await loadBook(book))[Number(chapter) - 1].v;
  return { date, word, passage, meaning, today, verse: clean(numbers.map((n) => text[n - 1]).join(" ")), href: chapterHref(book, Number(chapter), Number(from)), book, chapter: Number(chapter), verses: numbers };
}

/** Hoje e os próximos dias: a tela guardada no aparelho continua certa sem internet. */
export const wordsFrom = (date: string, days: number) =>
  Promise.all(Array.from({ length: days }, (_, i) => dailyWord(addDays(date, i))));
