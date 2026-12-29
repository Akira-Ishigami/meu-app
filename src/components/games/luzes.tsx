"use client";

import { lightsGoal, newLights, pressLight, SIDE } from "@/lib/games";
import { vibrate } from "../swipe";
import { Score } from "./frame";
import { LUZES, useSaved } from "./saved";

export function Luzes() {
  const [{ level, moves, start, lights }, save] = useSaved("luzes", LUZES);
  const begin = (next: number) => { const fresh = newLights(next); save({ level: next, moves: 0, start: fresh, lights: fresh }); };
  const won = lights?.every((on) => !on);
  return (
    <>
      <Score items={[["Nível", level], ["Toques", moves], ["Dá para fazer em", lightsGoal(level)]]} />
      <div className="mx-auto grid max-w-sm gap-2" style={{ gridTemplateColumns: `repeat(${SIDE}, 1fr)` }}>
        {(lights ?? Array<boolean>(SIDE * SIDE).fill(false)).map((on, i) => (
          <button key={i} type="button" aria-pressed={on} disabled={!lights || won} aria-label={`Linha ${Math.floor(i / SIDE) + 1}, coluna ${(i % SIDE) + 1}, ${on ? "acesa" : "apagada"}`}
            onClick={() => { vibrate(8); save({ moves: moves + 1, lights: pressLight(lights!, i) }); }}
            className={`aspect-square touch-manipulation rounded-xl border transition-colors ${on ? "border-accent bg-accent" : "border-line bg-surface"}`} />
        ))}
      </div>
      <p role="status" className="mt-5 min-h-7 text-lg">{won ? `Tudo apagado em ${moves} ${moves === 1 ? "toque" : "toques"}${moves <= lightsGoal(level) ? ". Perfeito!" : ""}` : ""}</p>
      {!lights ? <button type="button" className="btn btn-primary min-h-13 w-full" onClick={() => begin(level)}>Começar</button>
        : won ? <button type="button" className="btn btn-primary min-h-13 w-full" onClick={() => begin(level + 1)}>Próximo nível</button>
        : (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn border border-line" disabled={!moves} onClick={() => save({ moves: 0, lights: start })}>Recomeçar este</button>
            <button type="button" className="btn btn-quiet" onClick={() => begin(level)}>Trocar desafio</button>
          </div>
        )}
    </>
  );
}
