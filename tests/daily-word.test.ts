import { describe, expect, it } from "vitest";
import { WORDS } from "@/data/palavras";
import { dailyWord, wordsFrom } from "@/lib/daily-word";
import { addDays } from "@/lib/dates";

describe("palavra do dia", () => {
  it("tem texto na Bíblia do app para todas as passagens, sem sobras de formatação", async () => {
    const all = await wordsFrom("2026-12-28", WORDS.length);
    expect(new Set(all.map((w) => w.passage)).size).toBe(WORDS.length);
    for (const w of all) {
      expect(w.verse.length, w.passage).toBeGreaterThan(20);
      expect(w.verse, w.passage).toMatch(/^[\p{Lu}“].*[.!?”]$/u);
      expect(w.verse, w.passage).not.toMatch(/\(\p{L}+\):| -\p{L}|undefined|(?<!\p{L})(\p{L}+) \1(?!\p{L})/u);
      expect(w.verse.split("“").length, w.passage).toBe(w.verse.split("”").length);
      expect(w.href, w.passage).toMatch(/^\/biblia\/[a-z0-9-]+\/\d+#v\d+$/);
    }
  });
  it("é a mesma o dia inteiro, muda no dia seguinte e recomeça no fim da lista", async () => {
    const [a, b] = await wordsFrom("2027-03-01", 2);
    expect(a.word).not.toBe(b.word);
    expect((await dailyWord(addDays("2027-03-01", WORDS.length))).word).toBe(a.word);
    expect((await dailyWord("2026-01-01")).word).toBeTruthy();
  });
});
