// Transcreve a fala dentro do navegador, com o modelo aberto Whisper. O áudio não sai do aparelho.
import { env, pipeline, type AutomaticSpeechRecognitionPipeline, type ProgressInfo } from "@huggingface/transformers";

export type ToWorker = { id: number; audio: Float32Array };
export type FromWorker = { id: number; text: string } | { progress: number } | { ready: true } | { failed: string };

const scope = self as unknown as { postMessage(message: FromWorker): void; onmessage: ((event: MessageEvent<ToWorker>) => void) | null };

const wasm = env.backends.onnx.wasm;
if (wasm) {
  const file = (end: string) => `${self.location.origin}/voz/ort-wasm-simd-threaded.asyncify.${end}?v=${env.version}`;
  wasm.wasmPaths = { mjs: file("mjs"), wasm: file("wasm") };
}
env.allowLocalModels = false;

async function load(): Promise<AutomaticSpeechRecognitionPipeline> {
  const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  const hasGpu = Boolean(await gpu?.requestAdapter().catch(() => null));
  const sizes = new Map<string, [loaded: number, total: number]>();
  let shown = -1;
  const progress_callback = (info: ProgressInfo) => {
    if (info.status !== "progress" || !info.file.endsWith(".onnx")) return;
    sizes.set(info.file, [info.loaded, info.total]);
    const [loaded, total] = [...sizes.values()].reduce((sum, [a, b]) => [sum[0] + a, sum[1] + b], [0, 0]);
    const percent = total ? Math.floor((loaded / total) * 20) * 5 : 0;
    if (percent !== shown) scope.postMessage({ progress: (shown = percent) });
  };
  // Sem placa de vídeo o modelo maior demora demais.
  return hasGpu
    ? pipeline("automatic-speech-recognition", "onnx-community/whisper-small", { device: "webgpu", dtype: { encoder_model: "q4", decoder_model_merged: "q4" }, progress_callback })
    : pipeline("automatic-speech-recognition", "onnx-community/whisper-base", { device: "wasm", dtype: "q8", progress_callback });
}

const loading = load();
loading.then(() => scope.postMessage({ ready: true }), (error) => scope.postMessage({ failed: String(error) }));

let queue: Promise<unknown> = loading.catch(() => {});
scope.onmessage = ({ data: { id, audio } }) => {
  queue = queue.then(async () => {
    try {
      const result = await (await loading)(audio, { language: "portuguese", task: "transcribe", max_new_tokens: 200 });
      scope.postMessage({ id, text: (Array.isArray(result) ? result[0] : result).text });
    } catch (error) {
      console.error("[voz]", error);
      scope.postMessage({ id, text: "" });
    }
  });
};
