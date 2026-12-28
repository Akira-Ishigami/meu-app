"use client";

import { useState } from "react";
import { checkGuess, newSecret, PEGS, TRIES } from "@/lib/games";
import { vibrate } from "../swipe";
import { Score } from "./frame";
import { SENHA, useSaved } from "./saved";

// O número acompanha a cor, para quem confunde tons.
const COLOR = [["Vermelho", "#e5484d"], ["Laranja", "#f2994a"], ["Amarelo", "#f5d547"], ["Verde", "#4cc38a"], ["Azul", "#6ea8ff"], ["Rosa", "#e58fd0"]];
const Peg = ({ color }: { color?: number }) => (
  <span className={`grid size-11 place-items-center rounded-full font-display font-semibold text-ground ${color === undefined ? "border-2 border-dashed border-line" : ""}`} style={{ background: color === undefined ? undefined : COLOR[color][1] }}>
    {color === undefined ? "" : <><span aria-hidden>{color + 1}</span><span className="sr-only">{COLOR[color][0]}</span></>}
  </span>
);

export function Senha() {
  const [{ best, wins }, save] = useSaved("senha", SENHA);
  const [secret, setSecret] = useState<number[]>();
  const [guesses, setGuesses] = useState<number[][]>([]);
  const [guess, setGuess] = useState<number[]>([]);
  const last = guesses.at(-1);
  const won = Boolean(secret && last && checkGuess(secret, last).exact === PEGS);
  const over = won || guesses.length === TRIES;
  const start = () => { setSecret(newSecret()); setGuesses([]); setGuess([]); };
  const check = () => {
    vibrate(12);
    setGuesses([...guesses, guess]);
    setGuess([]);
    if (checkGuess(secret!, guess).exact === PEGS) save({ wins: wins + 1, best: best ? Math.min(best, guesses.length + 1) : guesses.length + 1 });
  };

  return (
    <>
      <Score items={[["Tentativa", secret ? `${Math.min(guesses.length + (over ? 0 : 1), TRIES)} de ${TRIES}` : "0"], ["Vitórias", wins], ["Menos tentativas", best || "Nenhuma"]]} />
      {!secret ? <button type="button" className="btn btn-primary min-h-13 w-full" onClick={start}>Começar</button> : (
        <>
          <ol className="grid gap-2">
            {guesses.map((g, i) => {
              const { exact, near } = checkGuess(secret, g);
              return (
                <li key={i} className="flex items-center justify-between gap-3 rounded-xl bg-surface p-2">
                  <span className="flex gap-1.5">{g.map((c, k) => <Peg key={k} color={c} />)}</span>
                  <span className="text-right text-sm"><span className="block">{exact} no lugar</span><span className="block text-soft">{near} fora do lugar</span></span>
                </li>
              );
            })}
          </ol>
          {over ? (
            <div className="mt-5 rounded-2xl bg-surface p-5">
              <p role="status" className="font-display text-xl font-semibold">{won ? `Acertou em ${guesses.length} ${guesses.length === 1 ? "tentativa" : "tentativas"}` : "Acabaram as tentativas"}</p>
              {!won && <p className="mt-2 text-soft">A senha era:</p>}
              <span className="mt-3 flex gap-1.5">{secret.map((c, k) => <Peg key={k} color={c} />)}</span>
              <button type="button" className="btn btn-primary mt-5 min-h-13 w-full" onClick={start}>Jogar de novo</button>
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-line p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="flex gap-1.5">{Array.from({ length: PEGS }, (_, k) => <Peg key={k} color={guess[k]} />)}</span>
                <button type="button" className="btn btn-quiet px-3 text-sm" disabled={!guess.length} onClick={() => setGuess(guess.slice(0, -1))}>Apagar</button>
              </div>
              <div className="mt-4 grid grid-cols-6 justify-items-center">
                {COLOR.map(([name], c) => <button key={name} type="button" disabled={guess.length === PEGS} aria-label={`Colocar ${name.toLowerCase()}`} className="press touch-manipulation rounded-full disabled:opacity-50" onClick={() => setGuess([...guess, c])}><Peg color={c} /></button>)}
              </div>
              <button type="button" className="btn btn-primary mt-4 min-h-13 w-full" disabled={guess.length < PEGS} onClick={check}>Conferir</button>
            </div>
          )}
        </>
      )}
    </>
  );
}
