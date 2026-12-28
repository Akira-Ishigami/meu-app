// Sons feitos no próprio aparelho, sem arquivo para baixar: funcionam sem internet.
type Note = [frequency: number, start: number, length: number, volume: number];
type Tone = { label: string; wave: OscillatorType; every: number; notes: Note[] };

export const TONES = {
  suave: { label: "Suave", wave: "sine", every: 3, notes: [[523, 0, 1.2, 0.5], [659, 0.4, 1.2, 0.5], [784, 0.8, 1.6, 0.5]] },
  sino: { label: "Sino", wave: "triangle", every: 2.5, notes: [[880, 0, 2, 0.6], [1760, 0, 1, 0.2], [660, 0.9, 1.6, 0.5]] },
  classico: { label: "Clássico", wave: "square", every: 1.2, notes: [[880, 0, 0.12, 0.35], [880, 0.2, 0.12, 0.35], [880, 0.4, 0.12, 0.35], [880, 0.6, 0.12, 0.35]] },
  forte: { label: "Forte", wave: "sawtooth", every: 1, notes: [[740, 0, 0.24, 0.6], [988, 0.25, 0.24, 0.6], [740, 0.5, 0.24, 0.6], [988, 0.75, 0.24, 0.6]] },
} as const satisfies Record<string, Tone>;
export type ToneName = keyof typeof TONES;
export const TONE_NAMES = Object.keys(TONES) as [ToneName, ...ToneName[]];

let audio: AudioContext | null = null;

/** O navegador só libera som a partir de um toque na tela. Chamado em todo toque. */
export function unlockSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state !== "running") void audio.resume().catch(() => {});
  } catch { /* aparelho sem som */ }
}
export const soundReady = () => audio?.state === "running";

/** No iPhone, "playback" toca mesmo com a chave no silencioso. */
function session(type: "playback" | "auto") {
  const target = (navigator as { audioSession?: { type: string } }).audioSession;
  try { if (target) target.type = type; } catch { /* sem suporte */ }
}

function play(tone: ToneName, out: AudioNode, ctx: AudioContext) {
  const { wave, notes } = TONES[tone] as Tone;
  for (const [frequency, start, length, volume] of notes) {
    const [osc, gain] = [ctx.createOscillator(), ctx.createGain()];
    const at = ctx.currentTime + start;
    osc.type = wave;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length);
  }
}

/** Uma vez, para avisos e para experimentar o som. */
export function playOnce(tone: ToneName) {
  if (audio && soundReady()) play(tone, audio.destination, audio);
}

/** Toca sem parar, do baixo ao alto em 30 segundos. Devolve como parar. */
export function ringLoud(tone: ToneName): () => void {
  session("playback");
  unlockSound();
  let volume: GainNode | null = null;
  const round = () => {
    if (!audio) return;
    if (!soundReady()) return void audio.resume().catch(() => {});
    if (!volume) {
      volume = audio.createGain();
      volume.gain.setValueAtTime(0.25, audio.currentTime);
      volume.gain.linearRampToValueAtTime(1, audio.currentTime + 30);
      volume.connect(audio.destination);
    }
    play(tone, volume, audio);
  };
  round();
  const timer = setInterval(round, TONES[tone].every * 1000);
  return () => {
    clearInterval(timer);
    volume?.disconnect();
    session("auto");
  };
}

/** Nota curta dos jogos. */
export function playNote(frequency: number, ms: number) {
  if (!audio || !soundReady()) return;
  const [osc, gain, at, end] = [audio.createOscillator(), audio.createGain(), audio.currentTime, audio.currentTime + ms / 1000];
  osc.type = "triangle";
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.3, at);
  gain.gain.setValueAtTime(0.3, Math.max(at, end - 0.04));
  gain.gain.linearRampToValueAtTime(0, end);
  osc.connect(gain).connect(audio.destination);
  osc.start(at);
  osc.stop(end);
}
