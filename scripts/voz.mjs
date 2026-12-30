// Copia para public/voz o motor que transcreve a fala no navegador. Roda sozinho antes de cada build.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/voz", { recursive: true });
for (const end of ["mjs", "wasm"]) {
  const name = `ort-wasm-simd-threaded.asyncify.${end}`;
  cpSync(`node_modules/onnxruntime-web/dist/${name}`, `public/voz/${name}`);
}
