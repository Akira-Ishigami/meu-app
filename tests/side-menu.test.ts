import { expect, test } from "vitest";
import { APP, GROUPS, TOP } from "@/components/side-menu";
import { AREAS } from "@/lib/areas";

test("o menu do computador não perde nem repete tela", () => {
  const menu = [...TOP, ...GROUPS.flatMap((g) => g.items), ...APP].map((i) => i.href);
  const all = AREAS.flatMap((a) => a.items).map((i) => i.href);
  // Conectar o Claude é aberto por dentro de Configurações.
  expect([...menu, "/configuracoes/claude"].sort()).toEqual(all.sort());
});
