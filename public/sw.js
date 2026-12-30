// Guarda as telas do app para abrir sem internet. Com internet, a tela vem sempre do servidor.
// As telas guardadas têm dados pessoais: o app só as mostra depois do desbloqueio e apaga ao sair da conta.
const PAGES = "meu-dia-paginas";
const FILES = "meu-dia-arquivos";
const PHOTOS = "meu-dia-paginas-fotos";
// Modelo que transcreve a fala, grande: baixado uma vez só.
const VOICE = "transformers-cache";
const MAX_PHOTOS = 60;
const INTRO = ["anel", "esquerda", "direita", "codigo", "chute", "grafico", "traco", "moldura", "inteiro"].map((name) => `/icons/abertura/${name}.webp`);
const PRIVATE = /^\/(login|bloqueio|oauth|api|configuracoes|assistente)(\/|$)/;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(FILES).then((c) => c.addAll(["/offline.html", "/icons/app-192.png", ...INTRO])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![PAGES, FILES, PHOTOS, VOICE].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function page(request) {
  const url = new URL(request.url);
  const key = url.pathname + url.search;
  try {
    const response = await fetch(request);
    if (response.ok && !response.redirected && response.type === "basic" && !PRIVATE.test(url.pathname)) {
      const html = await response.clone().text();
      const cache = await caches.open(PAGES);
      await cache.put(key, new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "x-saved": String(Date.now()) } }));
    }
    return response;
  } catch {
    const cache = await caches.open(PAGES);
    // A folha nova é sempre a mesma tela; o que muda no endereço é lido no aparelho.
    const saved = (await cache.match(key)) ?? (url.pathname === "/anotacoes/nova" ? await cache.match(url.pathname) : undefined);
    if (!saved) return caches.match("/offline.html");
    // A marca avisa o app que esta tela não passou pelo bloqueio do servidor.
    const html = (await saved.text()).replace("<html", `<html data-offline="${saved.headers.get("x-saved")}"`);
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
}

async function file(request) {
  const cache = await caches.open(FILES);
  const saved = await cache.match(request, { ignoreVary: true });
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function photo(request) {
  const cache = await caches.open(PHOTOS);
  try {
    const response = await fetch(request);
    if (response.ok && !response.redirected) {
      await cache.put(request, response.clone());
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(keys.length - MAX_PHOTOS, 0)).map((k) => cache.delete(k)));
    }
    return response;
  } catch (error) {
    const saved = await cache.match(request, { ignoreVary: true });
    if (saved) return saved;
    throw error;
  }
}

// Aviso que chega do servidor, com o app fechado.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data.json().notification; } catch { /* sem conteúdo */ }
  // O iPhone cancela a permissão de quem recebe e não mostra nada: sempre mostra.
  event.waitUntil(self.registration.showNotification(data.title || "Meu Dia", {
    body: data.body || "Tem algo na hora.", tag: data.tag, renotify: Boolean(data.tag), icon: "/icons/app-192.png", data: { url: data.navigate || "/" },
  }));
});

// Tocar na notificação traz o app de volta, já na tela certa.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async ([open]) => {
      if (!open) return self.clients.openWindow(url.href);
      await open.focus();
      if (url.pathname !== "/" && new URL(open.url).pathname !== url.pathname) await open.navigate(url.href).catch(() => {});
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate") event.respondWith(page(request));
  else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) event.respondWith(file(request));
  else if (url.pathname.startsWith("/api/fotos/")) event.respondWith(photo(request));
});
