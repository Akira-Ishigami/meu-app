"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { addTile, isStuck, newGrid, slide, type Direction } from "@/lib/games";
import { vibrate } from "../swipe";
import { Score } from "./frame";
import { JOGO_2048, useSaved } from "./saved";

const KEYS: Record<string, Direction> = { ArrowLeft: "esquerda", ArrowRight: "direita", ArrowUp: "cima", ArrowDown: "baixo" };
const TILE: Record<number, string> = { 2: "#3a3d3a", 4: "#4d4a3c", 8: "#7a5a26", 16: "#99641e", 32: "#b5651d", 64: "#c4512a", 128: "#c99a2e", 256: "#d9ac3c", 512: "#e5bd4f", 1024: "#efcf6b", 2048: "#ffe28a" };
const MIN = 24;

export function Jogo2048() {
  const [{ best, score, cells, before }, save] = useSaved("2048", JOGO_2048);
  const from = useRef<{ x: number; y: number } | null>(null);
  const stuck = Boolean(cells && isStuck(cells));
  const start = () => save({ score: 0, cells: newGrid(), before: null });
  const move = (to: Direction) => {
    if (!cells) return;
    const next = slide(cells, to);
    if (!next.moved) return;
    vibrate(6);
    save({ before: { cells, score }, cells: addTile(next.cells), score: score + next.points, best: Math.max(best, score + next.points) });
  };
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const to = KEYS[event.key];
    if (!to || !cells) return;
    event.preventDefault();
    move(to);
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    addEventListener("keydown", listener);
    return () => removeEventListener("keydown", listener);
  }, []);

  return (
    <>
      <Score items={[["Pontos", score.toLocaleString("pt-BR")], ["Recorde", best.toLocaleString("pt-BR")]]} />
      <div data-tabuleiro className="mx-auto grid max-w-sm touch-none grid-cols-4 gap-2 rounded-2xl bg-surface p-2 select-none"
        onPointerDown={(e) => { from.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerUp={() => { from.current = null; }}
        onPointerCancel={() => { from.current = null; }}
        onPointerMove={(e) => {
          // Anda assim que o gesto fica claro, sem esperar soltar o dedo.
          if (!from.current) return;
          const [x, y] = [e.clientX - from.current.x, e.clientY - from.current.y];
          if (Math.max(Math.abs(x), Math.abs(y)) < MIN) return;
          from.current = null;
          move(Math.abs(x) > Math.abs(y) ? (x > 0 ? "direita" : "esquerda") : y > 0 ? "baixo" : "cima");
        }}>
        {(cells ?? JOGO_VAZIO).map((v, i) => (
          <span key={`${i}-${v}`} className={`grid aspect-square place-items-center rounded-xl font-display font-semibold tabular-nums ${v ? "tile-in" : "bg-ground"} ${v >= 1000 ? "text-xl" : "text-3xl"}`}
            style={v ? { background: TILE[v] ?? "#fff3c4", color: v >= 128 ? "#121312" : "#fff" } : undefined}>{v || ""}</span>
        ))}
      </div>
      <p role="status" className="mt-5 min-h-7 text-lg">{stuck ? `Acabou o espaço. Fez ${score.toLocaleString("pt-BR")} pontos.` : cells?.some((v) => v >= 2048) ? "Chegou no 2048. Pode continuar." : ""}</p>
      {before && <button type="button" className="btn mb-2 min-h-13 w-full border border-line" onClick={() => save({ ...before, before: null })}>Desfazer a última</button>}
      <button type="button" className={`btn min-h-13 w-full ${!cells || stuck ? "btn-primary" : "border border-line"}`}
        onClick={() => { if (!cells || stuck || confirm("Começar outra partida? Os pontos desta se perdem.")) start(); }}>{!cells ? "Começar" : stuck ? "Jogar de novo" : "Nova partida"}</button>
    </>
  );
}
const JOGO_VAZIO = Array<number>(16).fill(0);
