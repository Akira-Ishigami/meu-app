import { expect, it } from "vitest";
import { isPublic } from "@/lib/fetch-page";
import { linkIn, nameFromLink, readProduct, storeName } from "@/lib/product";
import { HASH, readSent, storeButton } from "@/lib/store-button";

const LINK = "https://www.loja.com.br/placa";
const ld = (data: object) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

it("lê o produto dos dados da loja", () => {
  expect(readProduct(ld({ "@graph": [{ "@type": "Organization", name: "Loja" }, { "@type": "Product", name: "Placa &amp; cooler", image: ["/f/1.jpg"], offers: { price: 1899.9, priceCurrency: "BRL" } }] }), LINK))
    .toEqual({ name: "Placa & cooler", price_cents: 189990, image: "https://www.loja.com.br/f/1.jpg" });
  const price = (offers: unknown) => readProduct(ld({ "@type": "Product", name: "x", offers }), LINK)?.price_cents;
  expect([price([{ price: "2499.00" }]), price({ lowPrice: "1.299,50" }), price({ price: "2.599" }), price({ price: 99, priceCurrency: "USD" }), price(undefined)]).toEqual([249900, 129950, 259900, null, null]);
});

it("lê etiquetas da página e a Amazon", () => {
  expect(readProduct(`<script type="application/ld+json">{quebrado</script><meta content='Economize 35% em Baldur&#39;s Gate 3 no Steam' property='og:title'><meta property="og:image" content="https://f.com/a.jpg?t=1&amp;b=2"><meta itemprop="price" content="129,99">`, LINK))
    .toEqual({ name: "Baldur's Gate 3", price_cents: 12999, image: "https://f.com/a.jpg?t=1&b=2" });
  expect(readProduct(`<span id="productTitle"> Echo Dot </span><div id="corePrice_x"><span class="a-offscreen">R$&nbsp;1.349,00</span></div><img data-old-hires="https://m.com/e.jpg">`, LINK))
    .toEqual({ name: "Echo Dot", price_cents: 134900, image: "https://m.com/e.jpg" });
});

it("página de verificação não vira produto, e o nome sai do link", () => {
  expect(readProduct("<title>Just a moment...</title>", LINK)).toBeNull();
  expect(readProduct('<meta property="og:title" content="Loja">', LINK)).toBeNull();
  expect(nameFromLink("https://www.pichau.com.br/placa-de-video-gigabyte-geforce-rtx-3060-ti")).toBe("Placa de video gigabyte geforce rtx 3060 ti");
  expect(nameFromLink("https://produto.mercadolivre.com.br/MLB-123456-fone-de-ouvido-_JM")).toBe("Fone de ouvido");
  expect(nameFromLink("https://loja.com.br/p/123")).toBe("");
  expect(storeName("https://www.pichau.com.br/x")).toBe("pichau.com.br");
  expect([linkIn("Olha isso: https://a.com/b?c=1"), linkIn("loja.com.br/x"), linkIn("placa de video")]).toEqual(["https://a.com/b?c=1", "https://loja.com.br/x", ""]);
});

it("só busca endereço público", () => {
  expect(["127.0.0.1", "10.1.2.3", "169.254.169.254", "172.20.0.1", "192.168.0.1", "100.100.1.1", "::1", "::ffff:10.0.0.1", "fd00::1", "fe80::1"].filter(isPublic)).toEqual([]);
  expect(["104.16.1.1", "2606:4700::1111"].every(isPublic)).toBe(true);
});

it("lê o que o botão da loja mandou e recusa o resto", () => {
  const sent = (data: object) => readSent(HASH + encodeURIComponent(JSON.stringify(data)));
  expect(sent({ link: LINK, html: ld({ "@type": "Product", name: "x", offers: { price: 10 } }), photo: "data:image/svg+xml;base64,AA" })).toMatchObject({ product: { name: "x", price_cents: 1000 }, photo: "" });
  expect([sent({ link: "javascript:alert(1)", html: "" }), readSent("#outro"), readSent(HASH + "%7B")]).toEqual([null, null, null]);
  expect(storeButton("https://app.test")).toMatch(/^javascript:/);
});
