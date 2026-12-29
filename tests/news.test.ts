import { expect, it } from "vitest";
import { classify, organize, parseFeed, reach, type Feed } from "@/lib/news";

const feed: Feed = { name: "Site", url: "https://site.com.br/feed", host: "site.com.br" };
const item = (title: string, link = "https://www.site.com.br/a", extra = "", date = "Tue, 29 Dec 2026 18:00:00 +0000") =>
  `<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate>${extra}</item>`;

it("lê o RSS como texto puro e só aceita link do próprio site", () => {
  const [one, ...rest] = parseFeed(`<rss>${item("<![CDATA[Pai &amp; filho &#8220;bem&#8221; <b>hoje</b>]]>", undefined, "<category><![CDATA[Polícia]]></category><description><![CDATA[<p>Resumo</p><p>O post <a>x</a> apareceu primeiro em Vilhena Notícias</p>]]></description>")}
    ${item("a", "javascript:alert(1)")}${item("b", "https://site.com.br.evil.com/x")}${item("c", "https://evilsite.com.br/x")}${item("d", undefined, "", "ontem")}</rss>`, "site.com.br");
  expect(rest).toEqual([]);
  expect(one).toEqual({ title: "Pai & filho “bem” hoje", link: "https://www.site.com.br/a", summary: "Resumo", at: "2026-12-29T18:00:00.000Z", tags: ["policia"] });
  expect(parseFeed("<html>fora do ar</html>", "site.com.br")).toEqual([]);
});

it("separa por assunto", () => {
  for (const [title, kind] of [
    ["Colisão entre Biz e bicicleta elétrica deixa feridos em Vilhena", "acidentes"],
    ["Gaiola tomba, pega fogo durante trilha e comerciante morre, em Vilhena", "acidentes"],
    ["Ataque a tiros deixa duas mulheres feridas no bairro Alto Alegre", "policia"],
    ["Policiais encontram pé de maconha ao verificar motocicleta suspeita", "policia"],
    ["Mãe clama por socorro e denuncia falta de seringas no HR de Vilhena", "saude"],
    ["Vilhena paga até R$ 7,5 mil em seleção para engenheiros e técnicos", "empregos"],
    ["Réveillon Paris Royale aposta em open bar e gastronomia em Vilhena", "eventos"],
    ["Vereadores desistem de ação e nova Mesa Diretora da Câmara deve assumir", "cidade"],
    ["Semana terá calor de até 34 graus", "outras"],
  ]) expect(classify({ title, tags: [] }), title).toBe(kind);
  expect(classify({ title: "Vídeo circula na internet", tags: ["policial"] })).toBe("policia");
});

it("reconhece o que é da cidade", () => {
  const where = (title: string, summary = "", local = false) => reach({ title, summary }, local);
  expect(where("Moradores passam a noite na fila", "Em Vilhena (RO), a fila começou cedo")).toBe("vilhena");
  expect(where("Paulo Vilhena mostra os bastidores da novela")).toBeNull();
  expect(where("Homem morre em Cerejeiras")).toBe("regiao");
  expect(where("Anvisa proíbe produto")).toBeNull();
  expect(where("Nota de pesar", "", true)).toBe("vilhena");
  expect(where("Previsão do tempo hoje para Vilhena (RO): sol")).toBeNull();
});

it("junta os sites sem repetir e põe a mais nova primeiro", () => {
  const now = Date.parse("2026-12-29T20:00:00Z");
  const raw = (title: string, link: string, at: string) => ({ title, link, at, summary: "", tags: [] });
  const news = organize([
    { feed, items: [raw("Jovem é preso com maconha no centro de Vilhena", "https://a/1", "2026-12-29T10:00:00.000Z"), raw("Antiga de Vilhena", "https://a/2", "2026-12-01T10:00:00.000Z"), raw("Do futuro, Vilhena", "https://a/3", "2027-02-01T10:00:00.000Z")] },
    { feed: { ...feed, name: "Outro" }, items: [raw("Jovem preso com maconha no centro, em Vilhena", "https://b/1", "2026-12-29T09:00:00.000Z"), raw("Acidente em Vilhena", "https://b/2", "2026-12-29T12:00:00.000Z"), raw("Obra em Cacoal", "https://b/3", "2026-12-29T13:00:00.000Z")] },
  ], now);
  expect(news.map((n) => [n.link, n.kind])).toEqual([["https://b/3", "regiao"], ["https://b/2", "acidentes"], ["https://a/1", "policia"]]);
});
