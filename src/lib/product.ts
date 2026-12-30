import { parseMoney } from "./money";

/** O que dá para tirar da página de uma loja. */
export type Product = { name: string; price_cents: number | null; image: string };

const ENTITY: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
const plain = (text = "") => text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) =>
  hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : ENTITY[name.toLowerCase()] ?? all).replace(/\s+/g, " ").trim();
const attribute = (tag: string, name: string) => plain(tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"))?.slice(1).find((v) => v !== undefined));
const absolute = (src: unknown, base: string) => (typeof src === "string" && src && URL.canParse(src, base) ? new URL(src, base).href : "");

/** Em dados de página, 1899.9 é número; em texto, vale o jeito brasileiro. */
function cents(value: unknown): number | null {
  const text = String(value ?? "").trim();
  return /^\d+(\.\d+)?$/.test(text) && !/^\d{1,3}\.\d{3}$/.test(text) ? parseMoney(Number(text).toFixed(2)) : parseMoney(text);
}

type Data = Record<string, unknown>;
/** Procura o produto nos dados que a loja deixa para os buscadores (schema.org). */
function findProduct(node: unknown): Data | undefined {
  if (Array.isArray(node)) { for (const item of node) { const found = findProduct(item); if (found) return found; } return undefined; }
  if (!node || typeof node !== "object") return undefined;
  const data = node as Data;
  if (typeof data.name === "string" && (data.offers || [data["@type"]].flat().some((t) => t === "Product" || t === "ProductGroup"))) return data;
  return findProduct(data["@graph"] ?? data.mainEntity);
}
function offerPrice(offers: unknown): number | null {
  for (const offer of [offers].flat() as (Data | undefined)[]) {
    if (!offer || (offer.priceCurrency && offer.priceCurrency !== "BRL")) continue;
    const spec = [offer.priceSpecification].flat()[0] as Data | undefined;
    const price = cents(offer.price ?? offer.lowPrice ?? spec?.price) ?? (offer.offers ? offerPrice(offer.offers) : null);
    if (price) return price;
  }
  return null;
}
const firstImage = (image: unknown): unknown => { const one = [image].flat()[0]; return one && typeof one === "object" ? (one as Data).url ?? (one as Data).contentUrl : one; };

/** Nulo quando a página não é de um produto, como a de verificação contra robôs. */
export function readProduct(html: string, link: string): Product | null {
  let product: Data | undefined;
  for (const [, json] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { product ??= findProduct(JSON.parse(json)); } catch { /* Bloco com defeito: tenta o próximo. */ }
  }
  const meta = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\s[^>]*>/gi)) {
    const key = attribute(tag, "property") || attribute(tag, "name") || attribute(tag, "itemprop");
    if (key && !meta.has(key.toLowerCase())) meta.set(key.toLowerCase(), attribute(tag, "content"));
  }
  const currency = meta.get("product:price:currency") ?? meta.get("og:price:currency") ?? meta.get("pricecurrency") ?? "BRL";
  const metaPrice = currency === "BRL" ? cents(meta.get("product:price:amount") ?? meta.get("og:price:amount") ?? meta.get("price")) : null;
  // A Amazon não usa nenhum dos padrões.
  const amazon = plain(html.match(/id="productTitle"[^>]*>([^<]+)/)?.[1]);
  const shown = amazon && (html.match(/"priceAmount":([\d.]+)/)?.[1] ?? html.match(/id="corePrice[\s\S]{0,4000}?class="a-offscreen">\s*([^<]+)/)?.[1]);
  if (!product && !metaPrice && !amazon && !meta.get("og:type")?.includes("product")) return null;
  const name = plain(String(product?.name ?? "")) || amazon || (meta.get("og:title") ?? "").replace(/^Economize \d+% em | no Steam$/g, "").replace(/\s+[|–]\s+[^|–]+$/, "");
  if (!name) return null;
  return {
    name: name.slice(0, 200),
    price_cents: offerPrice(product?.offers) ?? metaPrice ?? (shown ? cents(plain(shown)) : null),
    image: absolute(firstImage(product?.image), link) || absolute(html.match(/data-old-hires="([^"]+)"/)?.[1], link) || absolute(meta.get("og:image"), link),
  };
}

/** Muitas lojas escrevem o nome do produto no próprio endereço. */
export function nameFromLink(link: string): string {
  if (!URL.canParse(link)) return "";
  const best = new URL(link).pathname.split("/").map((p) => { try { return decodeURIComponent(p); } catch { return p; } })
    .map((p) => p.replace(/\.\w{2,5}$/, "").replace(/^MLB-?\d+-/i, "").replace(/[-_]+JM$/, ""))
    .filter((p) => /[a-zà-ú]{3}/i.test(p) && p.split(/[-_]/).length > 2).sort((a, b) => b.length - a.length)[0] ?? "";
  const words = best.split(/[-_\s]+/).filter(Boolean);
  while (words.join(" ").length > 90) words.pop();
  const name = words.join(" ");
  return name && name[0].toUpperCase() + name.slice(1);
}
export const storeName = (link: string) => (URL.canParse(link) ? new URL(link).hostname.replace(/^(www|m|pt|store|produto)\./, "") : "");

/** O link vem com ou sem https, e às vezes com um texto antes, como no Compartilhar do celular. */
export function linkIn(text: string): string {
  const found = text.match(/https?:\/\/\S+/i)?.[0] ?? (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text.trim()) ? `https://${text.trim()}` : "");
  return URL.canParse(found) ? found : "";
}
