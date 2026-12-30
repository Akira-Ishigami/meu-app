import { expect, it } from "vitest";
import { byDay, lastUnfinished, mergeSeen, putSeen, readSeen, resumeAt, type Seen } from "@/lib/youtube-history";

const seen = (id: string, at: number, more: Partial<Seen> = {}): Seen => ({ id, title: id, note: "", at, ...more });
const at = (iso: string) => Date.parse(`${iso}-04:00`);
const ids = (list: Seen[]) => list.map((s) => s.id).join("");

it("guarda o mais novo primeiro, uma vez cada, com limite e sem perder a posição", () => {
  let list = putSeen([], seen("a", 1, { position: 700, length: 3000 }));
  list = putSeen(putSeen(list, seen("b", 2)), seen("a", 3));
  expect(ids(list)).toBe("ab");
  expect(list[0].position).toBe(700);
  for (let i = 0; i < 150; i++) list = putSeen(list, seen("v" + i, 10 + i));
  expect(list).toHaveLength(100);
});

it("separa pelo dia daqui e lê o que a versão anterior guardou", () => {
  const list = readSeen([{ id: "a", title: "a", note: "", day: "2026-12-29" }, { id: "b", title: "b", note: "", day: "2026-12-29" }, { id: "a", title: "a", note: "", day: "2026-12-28" }]);
  expect(byDay([seen("c", at("2026-12-29T23:50:00")), ...list, seen("d", at("2026-12-28T23:59:00"))]).map((d) => [d.day, ids(d.clips)])).toEqual([["2026-12-29", "cab"], ["2026-12-28", "d"]]);
  expect(readSeen({})).toEqual([]);
});

it("entre aparelhos vale o registro mais novo", () => {
  const list = mergeSeen([seen("a", 5, { position: 50 }), seen("b", 9, { position: 90 })], [seen("a", 8, { position: 80 }), seen("b", 2, { position: 20 }), seen("c", 7)]);
  expect(list.map((s) => [s.id, s.position])).toEqual([["b", 90], ["a", 80], ["c", undefined]]);
});

it("continua de onde parou, menos no começo, no fim e em vídeo curto pela lista", () => {
  const from = (position: number, length: number, short = false) => resumeAt(seen("a", 1, { position, length }), short);
  expect([from(754, 3000), from(6, 3000), from(2990, 3000), from(90, 200), from(90, 200, true), from(190, 200, true), resumeAt(undefined)]).toEqual([754, 0, 0, 0, 90, 0, 0]);
  expect(lastUnfinished([seen("a", 9, { position: 199, length: 200 }), seen("b", 8, { position: 90, length: 200 })])?.id).toBe("b");
});
