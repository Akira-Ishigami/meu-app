import { expect, it } from "vitest";
import { addSeen, byDay, type Seen } from "@/lib/youtube-history";

const clip = (id: string) => ({ id, title: id, note: "" });
it("guarda o mais novo primeiro, uma vez por dia, com limite", () => {
  let list: Seen[] = [];
  for (const [id, day] of [["a", "2026-12-28"], ["b", "2026-12-28"], ["a", "2026-12-29"], ["c", "2026-12-29"], ["a", "2026-12-29"]]) list = addSeen(list, clip(id), day);
  expect(byDay(list).map((d) => [d.day, d.clips.map((c) => c.id).join("")])).toEqual([["2026-12-29", "ac"], ["2026-12-28", "ba"]]);
  for (let i = 0; i < 300; i++) list = addSeen(list, clip("v" + i), "2026-12-30");
  expect(list).toHaveLength(200);
});
