// Separa a fala em frases pelas pausas, para transcrever uma de cada vez.

export const RATE = 16_000;
/** Pedaços de um décimo de segundo. */
export const CHUNK = RATE / 10;
const BEFORE = 4;
const PAUSE = 7;
const SHORTEST = 3;
const LONGEST = 200;
const QUIETEST = 0.004;

export const loudness = (chunk: Float32Array) => Math.sqrt(chunk.reduce((sum, x) => sum + x * x, 0) / (chunk.length || 1));

export function join(chunks: Float32Array[]): Float32Array {
  const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
}

/** Recebe o som em pedaços e devolve a frase quando ela termina. */
export function phraseCutter() {
  let noise = QUIETEST;
  let kept: Float32Array[] = [];
  let voiced = 0;
  let quiet = 0;
  const cut = () => {
    const phrase = voiced >= SHORTEST ? join(kept) : null;
    kept = [];
    voiced = quiet = 0;
    return phrase;
  };
  return {
    push(chunk: Float32Array): Float32Array | null {
      const level = loudness(chunk);
      // O ruído do ambiente desce na hora e sobe devagar.
      noise = level < noise ? level : noise * 0.98 + Math.min(level, noise * 2) * 0.02;
      const loud = level > Math.max(QUIETEST, noise * 2.5);
      kept.push(chunk);
      if (loud) {
        voiced++;
        quiet = 0;
      } else if (!voiced) {
        kept = kept.slice(-BEFORE);
        return null;
      } else quiet++;
      return quiet >= PAUSE || kept.length >= LONGEST ? cut() : null;
    },
    /** O que já foi falado da frase atual, em pedaços. */
    current: () => (voiced >= SHORTEST ? kept : []),
    cut,
  };
}

/** O modelo às vezes inventa legenda de vídeo quando só há ruído. */
export const cleanPhrase = (text: string) =>
  /legendas? (pela|por|de)|amara\.org|^\W*$/i.test(text) ? "" : text.replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪/g, "").replace(/\s+/g, " ").trim();
