"use client";

import { useState } from "react";
import { CUPS, goalFor, liters, waterTimes } from "@/lib/water";
import { Field } from "./ui";

type Start = { wake: string; sleep: string; goal: number; cup: number };

export function WaterFields({ start }: { start: Start }) {
  const [v, setV] = useState({ ...start, weight: "" });
  const set = (change: Partial<typeof v>) => setV((old) => ({ ...old, ...change }));
  const weight = Number(v.weight);
  const goal = weight >= 30 && weight <= 250 ? goalFor(weight) : v.goal;
  const times = v.wake && v.sleep ? waterTimes({ ...v, goal }) : null;
  return (
    <>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Acordo às"><input type="time" name="wake" required value={v.wake} onChange={(e) => set({ wake: e.target.value })} /></Field>
        <Field label="Durmo às"><input type="time" name="sleep" required value={v.sleep} onChange={(e) => set({ sleep: e.target.value })} /></Field>
      </div>
      <Field label="Meu peso em kg, para calcular a meta (opcional, não fica salvo)">
        <input name="weight" type="number" inputMode="numeric" min={30} max={250} placeholder="70" value={v.weight} onChange={(e) => set({ weight: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Meta do dia">
          <select name="goal" value={goal} onChange={(e) => set({ goal: Number(e.target.value), weight: "" })}>
            {[...new Set([1500, 2000, 2500, 3000, 3500, goal])].sort((a, b) => a - b).map((ml) => <option key={ml} value={ml}>{liters(ml)}</option>)}
          </select>
        </Field>
        <Field label="Meu copo">
          <select name="cup" value={v.cup} onChange={(e) => set({ cup: Number(e.target.value) })}>
            {[...new Set([...CUPS, v.cup])].sort((a, b) => a - b).map((ml) => <option key={ml} value={ml}>{ml} ml</option>)}
          </select>
        </Field>
      </div>
      <p aria-live="polite" className={times ? "" : "text-danger"}>{times ? `${times.length} copos: ${times.join(", ")}` : "Os copos ficariam perto demais. Escolha um copo maior."}</p>
      <p className="text-sm text-soft">A conta usa 35 ml por quilo, comum para adultos saudáveis. Com problema nos rins ou no coração, ou na gravidez, siga o que o seu médico disser.</p>
    </>
  );
}
