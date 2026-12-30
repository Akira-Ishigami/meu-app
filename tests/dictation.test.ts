import { describe, expect, it } from "vitest";
import { deviceDictation, speechText } from "@/lib/dictation";
import { CHUNK, cleanPhrase, phraseCutter } from "@/lib/phrases";

describe("ditado", () => {
  it("encaixa a fala no texto, com espaço e maiúscula", () => {
    expect(speechText("", "deus criou os céus")).toBe("Deus criou os céus");
    expect(speechText("Hoje", "aprendi  isto")).toBe(" aprendi isto");
    expect(speechText("Acabou.", "agora outra")).toBe(" Agora outra");
    expect(speechText("Título\n", "agora")).toBe("Agora");
    expect(speechText("algo", "  ")).toBe("");
  });
  it("entende a pontuação falada", () => {
    expect(speechText("", "senhor vírgula obrigado ponto final nova linha até amanhã ponto de interrogação")).toBe("Senhor, obrigado.\nAté amanhã?");
    expect(speechText("fim", "ponto final")).toBe(".");
    expect(speechText("", "um ponto importante")).toBe("Um ponto importante");
  });
  it("indica o ditado de cada aparelho", () => {
    expect(deviceDictation("Mozilla/5.0 (Windows NT 10.0) OPR/120")).toContain("Windows e H");
    expect(deviceDictation("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0)")).toContain("teclado do iPhone");
  });
});

describe("frases pela pausa", () => {
  const chunk = (level: number) => new Float32Array(CHUNK).fill(level);
  const feed = (levels: number[]) => {
    const cutter = phraseCutter();
    return { cutter, phrases: levels.map((l) => cutter.push(chunk(l))).filter((p) => p !== null) };
  };
  const times = (n: number, level: number) => Array<number>(n).fill(level);
  it("corta na pausa e ignora silêncio e estalos", () => {
    expect(feed(times(50, 0.001)).phrases).toHaveLength(0);
    expect(feed([...times(10, 0.001), 0.2, ...times(20, 0.001)]).phrases).toHaveLength(0);
    const { phrases } = feed([...times(10, 0.001), ...times(20, 0.1), ...times(10, 0.001), ...times(15, 0.1), ...times(10, 0.001)]);
    expect(phrases.map((p) => p.length / CHUNK)).toEqual([31, 25]);
  });
  it("ouve voz baixa, não se prende a ruído constante e corta fala sem fim", () => {
    expect(feed([...times(10, 0.0005), ...times(20, 0.008), ...times(8, 0.0005)]).phrases).toHaveLength(1);
    expect(feed(times(450, 0.1)).phrases.length).toBeGreaterThan(0);
  });
  it("entrega o resto ao parar", () => {
    const { cutter } = feed([...times(5, 0.001), ...times(10, 0.1)]);
    expect(cutter.cut()?.length).toBe(14 * CHUNK);
    expect(cutter.cut()).toBeNull();
  });
  it("descarta o que o modelo inventa no ruído", () => {
    expect(cleanPhrase(" Legendas pela comunidade Amara.org")).toBe("");
    expect(cleanPhrase(" [Música] Deus é bom.")).toBe("Deus é bom.");
    expect(cleanPhrase(" ... ")).toBe("");
  });
});
it("junta sinais falados com os que o modelo já pôs", () => {
  expect(speechText("", "Senhor, vírgula, obrigado. Ponto final.")).toBe("Senhor, obrigado.");
});
