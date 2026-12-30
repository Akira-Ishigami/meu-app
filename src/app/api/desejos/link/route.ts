import { fetchPublic } from "@/lib/fetch-page";
import { linkIn, nameFromLink, readProduct, type Product } from "@/lib/product";
import { requireUser } from "@/lib/supabase/server";

const answer = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const text = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
/** Cabe na resposta da Vercel depois de virar base64. */
const MAX_IMAGE = 3_000_000;

async function photo(src: string): Promise<string | undefined> {
  if (!src) return;
  const file = await fetchPublic(src, "image/webp,image/jpeg,image/png,image/*", MAX_IMAGE).catch(() => null);
  const type = file?.type.split(";")[0].trim() ?? "";
  return file && /^image\/(jpeg|png|webp|avif|gif)$/.test(type) ? `data:${type};base64,${file.body.toString("base64")}` : undefined;
}

/** Nome, preço e foto a partir do link da loja. Loja que barra robôs só rende o nome, que está no endereço. */
export async function POST(request: Request) {
  // Um site de fora não consegue mandar este cabeçalho sem permissão.
  if (request.headers.get("x-meu-dia") !== "1") return answer({ error: "Pedido inválido." }, 400);
  const body = await request.json().catch(() => null);
  const [link, image] = [linkIn(text(body?.link, 2000)), text(body?.image, 2000)];
  await requireUser();
  if (image) return answer({ photo: await photo(image) });
  if (!link) return answer({ error: "Confira o link da loja." }, 400);
  const page = await fetchPublic(link, "text/html", 4_000_000).catch((e) => { console.error("[desejos] link", e instanceof Error ? e.message : e); return null; });
  const product: Product | null = page && readProduct(page.body.toString("utf8"), page.url);
  if (!product) return answer({ name: nameFromLink(link), price_cents: null, blocked: true });
  return answer({ name: product.name, price_cents: product.price_cents, photo: await photo(product.image) });
}
