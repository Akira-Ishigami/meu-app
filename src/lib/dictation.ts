// Ditado: o navegador ouve e devolve o texto. Aqui ele é encaixado no que já estava escrito.

const SPOKEN: [RegExp, string][] = [
  [/\s*\bponto de interrogação/gi, "?"],
  [/\s*\bponto de exclamação/gi, "!"],
  [/\s*\bponto final\b/gi, "."],
  [/\s*\bvírgula\b/gi, ","],
  [/\s*\bnovo parágrafo\b\s*/gi, "\n\n"],
  [/\s*\bnova linha\b\s*/gi, "\n"],
];

/** O que foi falado, pronto para entrar depois de `before`: pontuação, maiúscula e espaço. */
export function speechText(before: string, said: string): string {
  let text = said.replace(/\s+/g, " ").trim();
  for (const [word, sign] of SPOKEN) text = text.replace(word, sign);
  if (!text) return "";
  // "senhor, vírgula," e "amém. ponto final." ficam com um sinal só, o mais forte.
  text = text.replace(/[.,?!](?:\s*[.,?!])+/g, (signs) => ["?", "!", "."].find((s) => signs.includes(s)) ?? ",");
  text = text.replace(/([.?!]\s+|\n)(\p{Ll})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase());
  if (/(^|[.?!]\s*|\n\s*)$/.test(before)) text = text.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
  return before && !/\s$/.test(before) && !/^[\s.,?!]/.test(text) ? ` ${text}` : text;
}

/** O Opera tem o reconhecimento de voz só no nome: não liga o microfone nem avisa que falhou. */
export const pretendsToHear = (agent: string) => /\bOPR\//.test(agent);

/** Outro jeito de ditar, do próprio aparelho, para quando o navegador não ouve. */
export function deviceDictation(agent: string): string {
  if (/iPhone|iPad/.test(agent)) return "Toque no texto e depois no microfone do teclado do iPhone.";
  if (/Windows/.test(agent)) return "Clique no texto, aperte as teclas Windows e H juntas e fale.";
  return "Toque no texto e use o microfone do teclado.";
}

// O TypeScript ainda não traz estes tipos para o nome usado no Safari e no Chrome.
type SpeechResult = { [index: number]: { transcript: string } };
export type Recognizer = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onstart: (() => void) | null;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export function newRecognizer(): Recognizer | null {
  const browser = window as unknown as Record<string, (new () => Recognizer) | undefined>;
  const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  if (!Speech) return null;
  const recognizer = new Speech();
  recognizer.lang = "pt-BR";
  recognizer.continuous = true;
  recognizer.interimResults = true;
  return recognizer;
}
