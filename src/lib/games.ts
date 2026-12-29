// Regras dos jogos, sem tela. Tudo funciona sem internet.
type Random = () => number;
const int = (max: number, random: Random) => Math.floor(random() * max);

// ---- Apagar as luzes (5 por 5) ----
export const SIDE = 5;
/** Tocar em uma luz inverte ela e as vizinhas de cima, de baixo e dos lados. */
export function pressLight(lights: boolean[], at: number): boolean[] {
  const [row, column] = [Math.floor(at / SIDE), at % SIDE];
  return lights.map((on, i) => {
    const distance = Math.abs(Math.floor(i / SIDE) - row) + Math.abs((i % SIDE) - column);
    return distance <= 1 ? !on : on;
  });
}
/** Em quantos toques o nível sempre se resolve. */
export const lightsGoal = (level: number) => Math.min(level + 2, 15);
/** Parte de tudo apagado e toca em lugares diferentes: sempre tem solução. */
export function newLights(level: number, random: Random = Math.random): boolean[] {
  const off = Array<boolean>(SIDE * SIDE).fill(false);
  for (;;) {
    const places = new Set<number>();
    while (places.size < lightsGoal(level)) places.add(int(off.length, random));
    const lights = [...places].reduce(pressLight, off);
    if (lights.some(Boolean)) return lights;
  }
}

// ---- Senha (4 cores entre 6) ----
export const PEGS = 4;
export const COLORS = 6;
export const TRIES = 10;
export const newSecret = (random: Random = Math.random) => Array.from({ length: PEGS }, () => int(COLORS, random));
/** exact: cor e lugar certos. near: a cor existe, mas em outro lugar. */
export function checkGuess(secret: number[], guess: number[]): { exact: number; near: number } {
  const exact = guess.filter((c, i) => c === secret[i]).length;
  const common = Array.from({ length: COLORS }, (_, c) => Math.min(secret.filter((x) => x === c).length, guess.filter((x) => x === c).length)).reduce((a, b) => a + b, 0);
  return { exact, near: common - exact };
}

// ---- 2048 ----
export const GRID = 4;
export type Direction = "esquerda" | "direita" | "cima" | "baixo";
export function addTile(cells: number[], random: Random = Math.random): number[] {
  const free = cells.flatMap((v, i) => (v ? [] : [i]));
  if (!free.length) return cells;
  const at = free[int(free.length, random)];
  return cells.map((v, i) => (i === at ? (random() < 0.9 ? 2 : 4) : v));
}
export const newGrid = (random: Random = Math.random) => addTile(addTile(Array<number>(GRID * GRID).fill(0), random), random);

/** Junta para a esquerda. Cada peça só se junta uma vez por jogada. */
function squeeze(line: number[]): { line: number[]; points: number } {
  const tiles = line.filter(Boolean);
  const out: number[] = [];
  let points = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === tiles[i + 1]) { out.push(tiles[i] * 2); points += tiles[i] * 2; i++; } else out.push(tiles[i]);
  }
  return { line: [...out, ...Array<number>(line.length - out.length).fill(0)], points };
}
export function slide(cells: number[], to: Direction): { cells: number[]; points: number; moved: boolean } {
  const next = [...cells];
  let points = 0;
  for (let n = 0; n < GRID; n++) {
    const line = Array.from({ length: GRID }, (_, i) => (to === "esquerda" || to === "direita" ? n * GRID + i : i * GRID + n));
    if (to === "direita" || to === "baixo") line.reverse();
    const result = squeeze(line.map((i) => cells[i]));
    line.forEach((i, k) => { next[i] = result.line[k]; });
    points += result.points;
  }
  return { cells: next, points, moved: next.some((v, i) => v !== cells[i]) };
}
export const isStuck = (cells: number[]) => (["esquerda", "direita", "cima", "baixo"] as const).every((d) => !slide(cells, d).moved);

// ---- Genius ----
export const PADS = 4;
export const nextStep = (sequence: number[], random: Random = Math.random) => [...sequence, int(PADS, random)];
/** Quanto tempo cada cor fica acesa, em milésimos: acelera até a rodada 14. */
export const stepTime = (round: number) => Math.max(230, 620 - round * 28);
