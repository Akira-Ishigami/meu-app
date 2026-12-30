import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

const PRIVATE = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) PRIVATE.addSubnet(net, bits, "ipv4");

/** Só endereço público: o link vem de fora e não pode alcançar a rede do servidor. */
export function isPublic(address: string): boolean {
  if (isIP(address) === 4) return !PRIVATE.check(address, "ipv4");
  // IPv6 público começa com 2 ou 3. O resto é local, de grupo ou IPv4 disfarçado.
  return /^[23][0-9a-f]{3}:/i.test(address) && !/^2002:/i.test(address);
}
async function check(url: URL) {
  if (!["http:", "https:"].includes(url.protocol) || url.port || url.username) throw new Error("Endereço recusado.");
  const found = await lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true });
  if (!found.length || !found.every((f) => isPublic(f.address))) throw new Error("Endereço recusado.");
}

/** Busca uma página ou foto, conferindo cada redirecionamento, com limite de tamanho. */
export async function fetchPublic(link: string, accept: string, max: number): Promise<{ url: string; type: string; body: Buffer } | null> {
  const signal = AbortSignal.timeout(9000);
  let url = new URL(link);
  for (let hop = 0; hop < 5; hop++) {
    await check(url);
    const response = await fetch(url, { signal, redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (compatible; MeuDia/1.0)", Accept: accept, "Accept-Language": "pt-BR,pt;q=0.9" } });
    const next = response.status >= 300 && response.status < 400 && response.headers.get("location");
    if (next) { await response.body?.cancel(); url = new URL(next, url); continue; }
    if (!response.ok || !response.body) { await response.body?.cancel(); return null; }
    const parts: Uint8Array[] = [];
    let size = 0;
    const reader = response.body.getReader();
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      size += read.value.length;
      if (size > max) { await reader.cancel(); return null; }
      parts.push(read.value);
    }
    return { url: url.href, type: response.headers.get("content-type") ?? "", body: Buffer.concat(parts) };
  }
  return null;
}
