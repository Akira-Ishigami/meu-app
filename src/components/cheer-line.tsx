"use client";

import { useEffect, useState } from "react";
import type { Mood } from "@/data/apoio";
import { nextPhrase } from "@/lib/cheer";

const NOW = "meu-dia-frase-agora";

/** Frase do momento. Troca quando algo é concluído ou o período do dia muda, nunca só por atualizar a tela. */
export function CheerLine({ mood, task, name, moment }: { mood: Mood; task?: string; name: string; moment: string }) {
  const [text, setText] = useState("");
  const slot = `${moment} ${mood} ${task ?? ""} ${name}`;
  useEffect(() => {
    let saved: { slot: string; text: string } | null = null;
    try { saved = JSON.parse(localStorage.getItem(NOW) ?? "null"); } catch { /* sorteia outra */ }
    if (saved?.slot !== slot) {
      saved = { slot, text: nextPhrase(mood, name, task) };
      localStorage.setItem(NOW, JSON.stringify(saved));
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- só o aparelho sabe quais frases já saíram
    setText(saved.text);
  }, [slot, mood, name, task]);
  return <p className="cheer mt-4 min-h-6 border-l-2 border-accent-dim pl-3 text-pretty text-soft">{text && <span key={text} className="peep">{text}</span>}</p>;
}
