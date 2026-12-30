import { readProduct, type Product } from "./product";

export const HASH = "#puxar=";
export type Sent = { link: string; html: string; photo?: string };

/**
 * Botão da barra de favoritos. Roda na página da loja, no navegador da pessoa: pega os dados do produto
 * que já estão ali e abre o app com eles depois do #, parte que não vai para servidor nenhum.
 */
function grab(app: string, hash: string) {
  const tab = window.open("about:blank");
  const tags = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => `<script type="application/ld+json">${s.textContent}</script>`)
    .concat([...document.querySelectorAll('meta[property],meta[itemprop],meta[name^="twitter"]')].map((m) => m.outerHTML)).join("");
  const amazon = document.querySelector("#productTitle");
  const price = document.querySelector("#corePrice_feature_div .a-offscreen,#corePriceDisplay_desktop_feature_div .a-offscreen");
  const big = document.querySelector("#landingImage")?.getAttribute("data-old-hires");
  const html = tags.slice(0, 200000) + (amazon ? `<i id="productTitle">${amazon.textContent}</i>` : "") + (price ? `<i id="corePrice"><i class="a-offscreen">${price.textContent}</i></i>` : "") + (big ? `<i data-old-hires="${big}">` : "");
  const go = (photo?: string) => {
    const url = `${app}/gastos/desejos${hash}${encodeURIComponent(JSON.stringify({ link: location.href.split("#")[0], html, photo }))}`;
    if (tab) tab.location.href = url; else window.open(url, "_self");
  };
  // A maior foto da tela é a do produto.
  const image = [...document.images].filter((i) => i.offsetWidth > 150 && i.naturalWidth > 150).sort((a, b) => b.offsetWidth * b.offsetHeight - a.offsetWidth * a.offsetHeight)[0];
  const src = document.querySelector('meta[property="og:image"]')?.getAttribute("content") || image?.currentSrc;
  if (!src) return go();
  fetch(src).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((bitmap) => {
    const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    go(canvas.toDataURL("image/jpeg", 0.75));
  }).catch(() => go());
}
export const storeButton = (app: string) => `javascript:${encodeURIComponent(`(${grab.toString()})(${JSON.stringify(app)},${JSON.stringify(HASH)})`)}`;

/** Lê o que o botão mandou. O conteúdo vem de outro site: só texto e uma foto JPEG passam. */
export function readSent(hash: string): { link: string; product: Product | null; photo: string } | null {
  if (!hash.startsWith(HASH)) return null;
  try {
    const { link, html, photo }: Sent = JSON.parse(decodeURIComponent(hash.slice(HASH.length)));
    if (!/^https?:\/\//.test(link)) return null;
    return { link: link.slice(0, 2000), product: readProduct(String(html), link), photo: /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo ?? "") ? photo! : "" };
  } catch { return null; }
}
