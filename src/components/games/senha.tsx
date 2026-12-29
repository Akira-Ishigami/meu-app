"use client";

import { checkGuess, newSecret, PEGS, TRIES } from "@/lib/games";
import { vibrate } from "../swipe";
import { Score } from "./frame";
import { SENHA, useSaved } from "./saved";

// O número acompanha a cor, para quem confunde tons.
const COLOR = [["Vermelho", "#e5484d"], ["Laranja", "#f2994a"], ["Amarelo", "#f5d547"], ["Verde", "#4cc38a"], ["Azul", "#6ea8ff"], ["Rosa", "#e58fd0"]];
const Peg = ({ color, small }: { color?: number; small?: boolean }) => (
  <span className={`grid ${small ? "size-9" : "size-11"} place-items-center rounded-full font-display font-semibold text-ground ${color === undefined ? "border-2 border-dashed border-line" : ""}`} style={{ background: color === undefined ? undefined : COLOR[color][1] }}>
    {color === undefined ? "" : <><span aria-hidden>{color + 1}</span><span className="sr-only">{COLOR[color][0]}</span></>}
  </span>
);

export function Senha() {
  const [{ best, wins, secret, guesses, guess }, save] = useSaved("senha", SENHA);
  const setGuess = (next: number[]) => save({ guess: next });
  const last = guesses.at(-1);
  const won = Boolean(secret && last && checkGuess(secret, last).exact === PEGS);
  const over = won || guesses.length === TRIES;
  const start = () => save({ secret: newSecret(), guesses: [], guess: [] });
  const check = () => {
    vibrate(12);
    const tries = guesses.length + 1;
    const right = checkGuess(secret!, guess).exact === PEGS;
    save({ guesses: [...guesses, guess], guess: [], ...(right && { wins: wins + 1, best: best ? Math.min(best, tries) : tries }) });
  };

  return (
    <>
      <Score items={[["Tentativa", secret ? `${Math.min(guesses.length + (over ? 0 : 1), TRIES)} de ${TRIES}` : "0"], ["Vitórias", wins], ["Menos tentativas", best || "Nenhuma"]]} />
      {!secret ? <button type="button" className="btn btn-primary min-h-13 w-full" onClick={start}>Começar</button> : (
        <>
          {over ? (
            <div className="rounded-2xl bg-surface p-5">
              <p role="status" className="font-display text-xl font-semibold">{won ? `Acertou em ${guesses.length} ${guesses.length === 1 ? "tentativa" : "tentativas"}` : "Acabaram as tentativas"}</p>
              {!won && <p className="mt-2 text-soft">A senha era:</p>}
              <span className="mt-3 flex gap-1.5">{secret.map((c, k) => <Peg key={k} color={c} />)}</span>
              <button type="button" className="btn btn-primary mt-5 min-h-13 w-full" onClick={start}>Jogar de novo</button>
            </div>
          ) : (
            <div className="rounded-2xl border border-line p-4">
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
          {/* A mais nova em cima: o painel de cores não sai do lugar. */}
          <ol className="mt-4 grid gap-2">
            {guesses.map((g, i) => ({ g, i })).reverse().map(({ g, i }) => {
              const { exact, near } = checkGuess(secret, g);
              return (
                <li key={i} className="flex items-center justify-between gap-2 rounded-xl bg-surface p-2">
                  <span className="w-5 text-center text-sm text-soft tabular-nums">{i + 1}</span>
                  <span className="flex gap-1">{g.map((c, k) => <Peg key={k} color={c} small />)}</span>
                  <span className="text-right text-sm"><span className="block">{exact} no lugar</span><span className="block text-soft">{near} fora do lugar</span></span>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </>
  );
}
