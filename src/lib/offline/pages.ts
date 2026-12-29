"use client";

import { disablePush } from "../push-client";
import { isOffline } from "./outbox";

// Mesmos nomes usados em public/sw.js.
const PAGES = "meu-dia-paginas";
const FILES = "meu-dia-arquivos";
const LAST = "meu-dia-guardado";

const MAIN = ["/", "/agenda", "/gastos", "/gastos/desejos", "/gastos/cotacoes", "/noticias", "/biblia", "/anotacoes", "/anotacoes/nova", "/tarefas", "/lembretes", "/despertador", "/notificacoes", "/lembretes/leitura", "/listas", "/guardei", "/emails", "/emails?aba=jogos", "/mais", "/agua", "/jogos", "/jogos/genius", "/jogos/senha", "/jogos/luzes", "/jogos/2048"];
// Ligadas às principais: folhas do caderno, capítulos do dia, outros períodos e meses.
const LINKED = [/^\/anotacoes\/[0-9a-f-]{36}$/, /^\/biblia\/[a-z0-9-]+\/\d+$/, /^\/gastos\?(?!.*exemplo)/, /^\/agenda\?/];
const PER_KIND = [20, 6, 4, 2];
const MAIN_AGE = 60 * 60_000;
/** Descanso entre uma tela e outra, para não disputar com o toque da pessoa. */
const PAUSE = 400;
const LINKED_AGE = 12 * 3_600_000;

const savedAt = (r: Response | undefined) => Number(r?.headers.get("x-saved") ?? 0);
const filesIn = (text: string) => [...new Set(text.match(/\/_next\/static\/[^"'\\\s)?]+/g) ?? [])];

async function saveFiles(html: string) {
  const cache = await caches.open(FILES);
  const save = async (url: string): Promise<void> => {
    let response = await cache.match(url);
    if (!response) {
      response = await fetch(url).catch(() => undefined);
      if (!response?.ok) return;
      await cache.put(url, response.clone());
    }
    // As fontes só aparecem dentro do CSS.
    if (url.endsWith(".css")) await Promise.all([...(await response.text()).matchAll(/url\(["']?([^"')]+)/g)]
      .filter(([, u]) => !u.startsWith("data:")).map(([, u]) => save(new URL(u, new URL(url, location.origin)).pathname)));
  };
  await Promise.all(filesIn(html).map(save));
}

async function savePage(url: string, maxAge: number): Promise<string | null> {
  const cache = await caches.open(PAGES);
  const old = await cache.match(url);
  if (Date.now() - savedAt(old) < maxAge) return old!.text();
  const response = await fetch(url, { cache: "no-store" });
  // Bloqueado ou sem sessão o servidor redireciona: isso não é a página.
  if (!response.ok || response.redirected) return null;
  const html = await response.text();
  await saveFiles(html);
  await cache.put(url, new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "x-saved": String(Date.now()) } }));
  return html;
}

async function each<T>(list: T[], work: (item: T) => Promise<void>) {
  for (const item of list) {
    if (document.visibilityState === "hidden") throw new Error("app fora da tela");
    await work(item);
    await new Promise((resolve) => setTimeout(resolve, PAUSE));
  }
}

const linksIn = (html: string) =>
  [...html.matchAll(/href="(\/[^"#]*)/g)].map((m) => m[1].replaceAll("&amp;", "&"));

let running = false;

const canSave = () => !running && "caches" in window && navigator.serviceWorker?.controller && !isOffline();

/** Depois de uma alteração: guarda só a tela aberta e a Hoje. As outras ficam para a próxima abertura do app. */
export async function saveCurrent() {
  if (!canSave()) return;
  localStorage.removeItem(LAST);
  running = true;
  try {
    const here = location.pathname + location.search;
    if (here !== "/" && (MAIN.includes(here) || LINKED.some((r) => r.test(here)))) await savePage(here, 0);
    await savePage("/", 0);
  } catch {
    // Sem conexão: a cópia anterior continua valendo.
  } finally {
    running = false;
  }
}

/** Guarda no aparelho as telas que devem abrir sem internet. */
export async function savePages() {
  if (!canSave()) return;
  if (Date.now() - Number(localStorage.getItem(LAST) ?? 0) < MAIN_AGE) return;
  running = true;
  try {
    const found = LINKED.map(() => new Set<string>());
    const here = location.pathname + location.search;
    if (LINKED.some((r) => r.test(here))) await savePage(here, 0);
    await each(MAIN, async (url) => {
      const html = await savePage(url, 0);
      linksIn(html ?? "").forEach((link) => LINKED.forEach((r, i) => { if (r.test(link) && found[i].size < PER_KIND[i]) found[i].add(link); }));
    });
    await each(found.flatMap((s) => [...s]), async (url) => { await savePage(url, LINKED_AGE); });
    localStorage.setItem(LAST, String(Date.now()));
    await prune();
  } catch {
    // Perdeu a conexão no meio: fica com o que já foi guardado.
  } finally {
    running = false;
  }
}

/** Tira arquivos de versões antigas do app que nenhuma tela guardada usa mais. */
async function prune() {
  const [pages, files] = await Promise.all([caches.open(PAGES), caches.open(FILES)]);
  const used = new Set<string>();
  for (const request of await pages.keys()) filesIn((await (await pages.match(request))?.text()) ?? "").forEach((f) => used.add(f));
  for (const request of await files.keys()) {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/_next/static/") && /\.(js|css)$/.test(path) && !used.has(path)) await files.delete(request);
  }
}

/** Ao sair da conta, as telas guardadas saem do aparelho. A fila de envio fica. */
export async function forgetPages() {
  localStorage.removeItem(LAST);
  await disablePush().catch(() => {});
  if ("caches" in window) await Promise.all([PAGES, `${PAGES}-fotos`].map((name) => caches.delete(name)));
}
