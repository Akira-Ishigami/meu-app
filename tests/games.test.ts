import { expect, it } from "vitest";
import { addTile, checkGuess, isStuck, newGrid, newLights, newSecret, nextStep, pressLight, slide, stepTime } from "@/lib/games";

it("luzes: tocar duas vezes desfaz, e o canto só tem duas vizinhas", () => {
  const off = Array<boolean>(25).fill(false);
  expect(pressLight(off, 0).filter(Boolean)).toHaveLength(3);
  expect(pressLight(off, 4)[5]).toBe(false);
  expect(pressLight(pressLight(off, 12), 12)).toEqual(off);
  for (let level = 1; level < 30; level++) expect(newLights(level).some(Boolean)).toBe(true);
});
it("senha: conta certas e fora do lugar sem contar a mesma cor duas vezes", () => {
  expect(checkGuess([0, 1, 2, 3], [0, 1, 2, 3])).toEqual({ exact: 4, near: 0 });
  expect(checkGuess([0, 0, 1, 2], [0, 1, 0, 0])).toEqual({ exact: 1, near: 2 });
  expect(checkGuess([5, 5, 5, 5], [0, 1, 2, 3])).toEqual({ exact: 0, near: 0 });
  expect(newSecret()).toHaveLength(4);
});
it("2048: cada peça se junta uma vez por jogada", () => {
  const row = (a: number[]) => [...a, ...Array<number>(12).fill(0)];
  expect(slide(row([2, 2, 2, 2]), "esquerda")).toMatchObject({ cells: row([4, 4, 0, 0]), points: 8, moved: true });
  expect(slide(row([2, 2, 4, 0]), "direita").cells).toEqual(row([0, 0, 4, 4]));
  expect(slide(row([2, 4, 8, 16]), "esquerda").moved).toBe(false);
  expect(slide(row([2, 0, 0, 0]), "baixo").cells[12]).toBe(2);
  expect(newGrid().filter(Boolean)).toHaveLength(2);
  expect(isStuck([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2])).toBe(true);
  expect(addTile([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 0]).filter(Boolean)).toHaveLength(16);
});
it("genius: cresce de um em um e acelera", () => {
  expect(nextStep([1, 2]).slice(0, 2)).toEqual([1, 2]);
  expect(stepTime(1)).toBeGreaterThan(stepTime(10));
  expect(stepTime(50)).toBe(230);
});
