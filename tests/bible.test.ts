import { describe, expect, it } from "vitest";
import { verseCount } from "@/data/versiculos";
import { bookFromSlug, BOOKS, bookSlug, buildPlan, chapterHref, findBook, neighbor, pageNoteId, pageOfNote, passageChapters } from "@/lib/bible";
import { THEMES } from "@/data/temas";
import { loadBook, parseReference, searchVerses, themeVerses } from "@/lib/bible-text";
import { fitText, monthsToBuy } from "@/lib/wishes";

it("traz a Bíblia inteira, com os capítulos da lista de livros", async () => {
  let verses = 0;
  const empty: string[] = [];
  for (const [i, [name, chapters]] of BOOKS.entries()) {
    const book = await loadBook(i + 1);
    expect(book.length, name).toBe(chapters);
    book.forEach((c, n) => c.v.forEach((text, v) => {
      verses++;
      if (!text) empty.push(`${name} ${n + 1}:${v + 1}`);
      if (/[\\<>]|\s{2}/.test(text)) throw new Error(`${name} ${n + 1}:${v + 1}: ${text}`);
    }));
  }
  expect(verses).toBe(31102);
  expect(empty).toEqual(["Atos 28:29"]);
});

it("acha livros e referências", async () => {
  BOOKS.forEach(([name], i) => {
    expect(bookFromSlug(bookSlug(i + 1))).toBe(i + 1);
    expect(findBook(name)).toBe(i + 1);
  });
  expect(await parseReference("joao 3:16")).toEqual({ book: 43, chapter: 3, verse: 16 });
  expect(await parseReference("1co 13")).toEqual({ book: 46, chapter: 13, verse: undefined });
  expect(await parseReference("Salmos 151")).toBeNull();
  expect(await parseReference("João 3:99")).toBeNull();
  expect(chapterHref(46, 13, 4)).toBe("/biblia/1-corintios/13#v4");
});

it("busca por palavras sem acento", async () => {
  const { total, verses } = await searchVerses("senhor PASTOR faltara", 50);
  expect([total, verses[0].book, verses[0].chapter]).toEqual([1, 19, 23]);
  expect((await searchVerses("(.*", 50)).total).toBe(0);
});

it("passa de um livro para o outro e abre os capítulos do plano", () => {
  expect(neighbor(1, 50, 1)).toEqual({ book: 2, chapter: 1 });
  expect(neighbor(2, 1, -1)).toEqual({ book: 1, chapter: 50 });
  expect([neighbor(1, 1, -1), neighbor(66, 22, 1)]).toEqual([null, null]);
  expect(buildPlan("biblia_1_ano").flatMap(passageChapters)).toHaveLength(1189);
});

it("diz se o desejo cabe no mês", () => {
  expect(fitText(5000, 8000)?.ok).toBe(true);
  expect(fitText(9000, 8000)?.ok).toBe(false);
  expect([fitText(null, 8000), fitText(100, null)]).toEqual([null, null]);
  expect([monthsToBuy(9000, 4000), monthsToBuy(3000, 4000), monthsToBuy(9000, -1), monthsToBuy(9_000_000, 100)]).toEqual([3, null, null, null]);
});

describe("palavras-chave", () => {
  it("todas abrem com os versículos escolhidos e têm outros depois", async () => {
    expect(new Set(THEMES.map((t) => t.slug)).size).toBe(THEMES.length);
    for (const theme of THEMES) {
      const { total, verses } = await themeVerses(theme, 50);
      expect(await Promise.all(theme.start.map(parseReference)), theme.name)
        .toEqual(verses.slice(0, theme.start.length).map(({ book, chapter, verse }) => ({ book, chapter, verse })));
      expect(total, theme.name).toBeGreaterThan(15);
      expect(new Set(verses.map((v) => `${v.book}.${v.chapter}.${v.verse}`)).size, theme.name).toBe(verses.length);
    }
  });
  it("a busca digitada não confunde fé com fez nem amor com amorreus", async () => {
    expect((await searchVerses("fé", 9999)).verses.every((v) => /(^|[^\p{L}])fé([^\p{L}]|$)/iu.test(v.text))).toBe(true);
    expect((await searchVerses("amor", 9999)).verses.some((v) => /amorreu/i.test(v.text) && !/amor(es)?[^\p{L}]/iu.test(v.text))).toBe(false);
    expect((await searchVerses("alegr", 1)).total).toBeGreaterThan(100);
  });
});

describe("folha de cada capítulo", () => {
  it("tem um id fixo, que volta para o mesmo capítulo", () => {
    expect(pageNoteId(1, 4)).toBe("b1b11a00-0000-4000-8000-000000001004");
    expect(pageOfNote(pageNoteId(19, 119))).toEqual({ book: 19, chapter: 119 });
    expect(pageOfNote(crypto.randomUUID())).toBeNull();
    expect(pageOfNote(pageNoteId(1, 51))).toBeNull();
  });
  it("sabe quantos versículos cada capítulo tem", async () => {
    for (let book = 1; book <= BOOKS.length; book++) {
      const chapters = await loadBook(book);
      expect(chapters.map((_, i) => verseCount(book, i + 1))).toEqual(chapters.map((c) => c.v.length));
    }
    expect(verseCount(1, 51)).toBe(0);
  });
});
