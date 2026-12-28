// Converte os arquivos USFM da Bíblia Livre (https://ebible.org/details.php?id=porbr2018) em um JSON por livro.
// Uso: node scripts/importar-biblia.mjs <pasta com os .usfm>
// Formato: lista de capítulos { t?: título do salmo, v: versículos em ordem }.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2];
const target = new URL("../src/data/biblia/", import.meta.url);
mkdirSync(target, { recursive: true });

const clean = (text) => text
  .replace(/\\f .*?\\f\*/gs, "").replace(/\\rq .*?\\rq\*/gs, "").replace(/\\add\*?/g, "")
  .replace(/\s+/g, " ").replace(/ ([,.;:!?])/g, "$1").trim();

// Na fonte, Marcos 5:19 está colado no 18, sem número. O texto está completo; só falta a separação.
const fix = (file, text) => (file.includes("MRK")
  ? text.replace("rogou-lhe que estivesse com ele. Porém Jesus", "rogou-lhe que estivesse com ele.\n\\v 19  Porém Jesus") : text);

const files = readdirSync(source).filter((f) => f.endsWith(".usfm")).sort();
if (files.length !== 66) throw new Error(`Esperava 66 livros, achei ${files.length}.`);
let total = 0;
files.forEach((file, i) => {
  const chapters = fix(file, readFileSync(join(source, file), "utf8")).split(/^\\c /m).slice(1).map((block, c) => {
    if (parseInt(block) !== c + 1) throw new Error(`${file}: capítulo fora de ordem.`);
    const title = block.match(/^\\d (.*)$/m)?.[1];
    const v = block.split(/^\\v /m).slice(1).map((verse, n) => {
      const [, number, text] = verse.match(/^(\S+)\s+([\s\S]*)$/);
      if (number !== String(n + 1)) throw new Error(`${file} ${c + 1}: versículo ${number} fora de ordem.`);
      const result = clean(text.replace(/^\\p\s*$/gm, ""));
      // Atos 28:29 vem vazio na fonte: a tela avisa que esta tradução não traz o versículo.
      if ((!result && !text.includes("28:29")) || result.includes("\\")) throw new Error(`${file} ${c + 1}:${number}: marcação não tratada: ${result}`);
      return result;
    });
    total += v.length;
    return { ...(title && { t: clean(title) }), v };
  });
  writeFileSync(new URL(`${i + 1}.json`, target), JSON.stringify(chapters));
});
console.log(`${files.length} livros, ${total} versículos`);
