"use client";

import { CHUNK, cleanPhrase, join, loudness, phraseCutter, RATE } from "./phrases";
import type { FromWorker, ToWorker } from "./speech-worker";

export type Listener = {
  /** Texto da frase atual; `done` quando ela terminou. */
  onText: (text: string, done: boolean) => void;
  onInfo: (message: string) => void;
  onProblem: (reason: string) => void;
  /** Acabou de escrever o que faltava, depois de parar. */
  onEnd: () => void;
};

const IDLE_MS = 3 * 60_000;
const LIVE = 20;

let worker: Worker | undefined;
let isReady = false;
let resting: ReturnType<typeof setTimeout> | undefined;

function forget() {
  worker?.terminate();
  worker = undefined;
  isReady = false;
}

// Entrega o som em pedaços iguais. Fica em um texto porque roda fora da página.
const TAP = `registerProcessor("tap",class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(${CHUNK});this.n=0}
process([[c]]){if(c)for(const x of c){this.b[this.n++]=x;if(this.n===${CHUNK}){this.port.postMessage(this.b.slice());this.n=0}}return true}})`;

const micProblem = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "O microfone está bloqueado para o app. Toque no cadeado ao lado do endereço e libere.";
  if (name === "NotFoundError") return "Não encontrei um microfone.";
  if (name === "NotReadableError") return "Outro programa está usando o microfone.";
  return "O microfone não ligou.";
};

/** Computador ouve sozinho. No celular o modelo não cabe na memória do navegador. */
export const canListen = (agent: string) =>
  !/iPhone|iPad|Android|Mobile/.test(agent) && typeof Worker !== "undefined" && typeof AudioWorkletNode !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

/** Ouve pelo microfone e transcreve no próprio navegador. Devolve como parar: escrevendo o final ou descartando. */
export function listen({ onText, onInfo, onProblem, onEnd }: Listener): (discard?: boolean) => void {
  let over = false;
  let stopping = false;
  let stream: MediaStream | undefined;
  let context: AudioContext | undefined;
  let name = "";
  let nextId = 0;
  /** Frase inteira ou só o começo dela, na ordem em que foram enviadas. */
  const sent = new Map<number, "whole" | "part">();
  const cutter = phraseCutter();
  let peak = 0;
  let chunks = 0;
  let shownAt = 0;
  clearTimeout(resting);

  const release = () => {
    stream?.getTracks().forEach((track) => track.stop());
    void context?.close().catch(() => {});
    stream = context = undefined;
  };
  const end = () => {
    if (over) return;
    over = true;
    release();
    worker?.removeEventListener("message", onMessage);
    worker?.removeEventListener("error", onError);
    // O modelo ocupa memória: sai depois de um tempo sem uso.
    resting = setTimeout(forget, IDLE_MS);
  };
  const fail = (reason: string) => {
    if (over) return;
    end();
    onProblem(reason);
  };
  const finish = () => {
    if (!stopping || sent.size) return;
    end();
    onEnd();
  };
  const send = (audio: Float32Array, kind: "whole" | "part") => {
    const id = Date.now() * 1000 + nextId++;
    sent.set(id, kind);
    worker!.postMessage({ id, audio } satisfies ToWorker, [audio.buffer]);
  };
  const heard = () => { if (!stopping) onInfo(`Ouvindo${name && ` pelo ${name}`}. Pode falar.`); };

  function onMessage({ data }: MessageEvent<FromWorker>) {
    if ("failed" in data) {
      console.error("[voz]", data.failed);
      forget();
      return fail("Não consegui preparar o ditado. Confira a internet e tente de novo.");
    }
    if ("ready" in data) {
      isReady = true;
      return heard();
    }
    if ("progress" in data) return isReady ? undefined : onInfo(`Preparando o ditado, só na primeira vez: ${data.progress}%. Já pode falar.`);
    const kind = sent.get(data.id);
    if (!kind) return;
    sent.delete(data.id);
    const text = cleanPhrase(data.text);
    // Um começo que chega depois da frase inteira ter sido pedida ainda vale: a inteira troca o texto.
    if (text || kind === "whole") onText(text, kind === "whole");
    finish();
  }
  function onError() {
    forget();
    fail("Não consegui preparar o ditado neste navegador.");
  }

  const onChunk = (chunk: Float32Array) => {
    if (over || stopping) return;
    chunks++;
    peak = Math.max(peak, loudness(chunk));
    if (chunks === 50 && peak < 0.0005) onInfo(`O microfone${name && ` ${name}`} está mudo. Veja o botão de mudo dele ou escolha outro no Windows.`);
    const phrase = cutter.push(chunk);
    if (phrase) {
      shownAt = 0;
      return send(phrase, "whole");
    }
    // Enquanto a pessoa fala sem pausa, mostra o que já entendeu.
    const current = cutter.current();
    if (isReady && !sent.size && current.length - shownAt >= LIVE) {
      shownAt = current.length;
      send(join(current), "part");
    }
  };

  onInfo("Ligando o microfone.");
  void (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (over || stopping) {
        release();
        return finish();
      }
      const [track] = stream.getAudioTracks();
      name = track.label.replace(/^(Default|Padrão|Communications|Comunicações) - /i, "").replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, "");
      track.addEventListener("ended", () => fail("O microfone foi desligado."));
      if (!worker) worker = new Worker(new URL("./speech-worker.ts", import.meta.url), { type: "module" });
      worker.addEventListener("message", onMessage);
      worker.addEventListener("error", onError);
      if (isReady) heard();
      else onInfo("Preparando o ditado. Já pode falar.");
      context = new AudioContext({ sampleRate: RATE });
      const url = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
      await context.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
      if (over || !context) return;
      const tap = new AudioWorkletNode(context, "tap", { numberOfOutputs: 0 });
      tap.port.onmessage = (event: MessageEvent<Float32Array>) => onChunk(event.data);
      context.createMediaStreamSource(stream).connect(tap);
      await context.resume();
    } catch (error) {
      console.error("[voz]", error);
      fail(micProblem(error));
    }
  })();

  return (discard) => {
    if (over) return;
    if (discard) return end();
    if (stopping) return;
    stopping = true;
    const rest = worker && cutter.cut();
    release();
    if (rest) send(rest, "whole");
    if (sent.size) onInfo(isReady ? "Escrevendo o final." : "Terminando de preparar para escrever o que você falou.");
    finish();
  };
}
