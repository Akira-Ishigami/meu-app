import { describe, expect, it } from "vitest";
import { deviceDictation, speechText } from "@/lib/dictation";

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
