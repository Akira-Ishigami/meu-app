"use client";

import { useSyncExternalStore } from "react";
import { nowLocal } from "@/lib/dates";
import type { ActionResult } from "@/lib/types";
import type { Act } from "./act";
import { OFFLINE_ACTIONS, ONLINE_ACTIONS, type ActionName } from "./registry";

export type Queued = { seq: number; name: ActionName; args: unknown[]; at: number; error?: string };
type State = { items: Queued[]; offline: boolean; sending: boolean };
type Action = Act | ((...args: never[]) => Promise<ActionResult>);

const EMPTY: State = { items: [], offline: false, sending: false };
let state = EMPTY;
const listeners = new Set<() => void>();
const set = (change: Partial<State>) => {
  state = { ...state, ...change };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useOutbox = () => useSyncExternalStore(subscribe, () => state, () => EMPTY);
export const queuedItems = () => state.items;
export const isOffline = () => state.offline || !navigator.onLine;
export const setOffline = (offline: boolean) => { if (state.offline !== offline) set({ offline }); };

// ---- Gravação no aparelho (IndexedDB) ----

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("meu-dia", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("fila", { keyPath: "seq", autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function store<T>(mode: IDBTransactionMode, query: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("fila", mode);
      const request = query(tx.objectStore("fila"));
      // Só confirma depois que a transação inteira foi gravada.
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("meu-dia-fila");
const reload = async () => set({ items: await store<Queued[]>("readonly", (s) => s.getAll()) });
const changed = async () => {
  await reload();
  channel?.postMessage("mudou");
};
let loaded: Promise<void> | undefined;
/** Lê a fila gravada na primeira vez em que ela é usada. */
export const ready = () => (loaded ??= reload().catch(console.error).then(() => {
  channel?.addEventListener("message", () => void reload());
}));

// FormData não pode ser gravado; vira uma lista de pares.
type Packed = { form: [string, string][] };
const isPacked = (v: unknown): v is Packed => typeof v === "object" && v !== null && Array.isArray((v as Packed).form);
const pack = (v: unknown) => (v instanceof FormData ? { form: [...v].filter(([, x]) => typeof x === "string") } : v);
const unpack = (v: unknown) => {
  if (!isPacked(v)) return v;
  const form = new FormData();
  v.form.forEach(([k, x]) => form.append(k, x));
  return form;
};
export const formOf = (q: Queued) => new Map(q.args.filter(isPacked).flatMap((p) => p.form));

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const matches = (q: Queued, action: Act) => q.name === action.name && action.args.every((a, i) => same(q.args[i], a));

type NoteArgs = [id: string, note: { title: string; content: string; tags: string; photo?: string; create?: boolean }];
export const noteArgs = (q: Queued) => q.args as NoteArgs;

async function enqueue(name: ActionName, args: unknown[]) {
  const packed = args.map(pack);
  // O caderno salva a cada pausa e a Bíblia a cada capítulo: basta a versão mais nova.
  const old = name === "savePosition" ? state.items.find((q) => q.name === name)
    : name === "saveNote" ? state.items.find((q) => q.name === name && q.args[0] === packed[0]) : undefined;
  if (old && name === "saveNote") packed[1] = { photo: noteArgs(old)[1].photo, ...JSON.parse(JSON.stringify(packed[1])) };
  if (old) await store("readwrite", (s) => s.put({ ...old, args: packed, at: Date.now(), error: undefined }));
  else await store("readwrite", (s) => s.add({ name, args: packed, at: Date.now() }));
  await changed();
}

// ---- Execução ----

/** Dá a cada criação um número próprio e fixa a data, para o reenvio ter o mesmo resultado. */
function prepare(name: ActionName, args: unknown[]): unknown[] {
  if (args[0] === null && args[1] instanceof FormData) args[1].set("new_id", crypto.randomUUID());
  if (name === "quickCapture" || name === "addListItems") return [...args, crypto.randomUUID()];
  if (name === "setBillPaid") return [...args, nowLocal().date];
  return args;
}

const call = (name: ActionName, args: unknown[]) =>
  ({ ...OFFLINE_ACTIONS, ...ONLINE_ACTIONS }[name] as (...a: unknown[]) => Promise<ActionResult | undefined>)(...args.map(unpack));

// Falha de rede chega como TypeError; redirecionamentos e erros do Next têm "digest".
const isNetworkError = (e: unknown) => e instanceof TypeError && !("digest" in e);

let afterChange = () => {};
export const onChange = (run: () => void) => { afterChange = run; };

/** Executa a ação. Sem internet, guarda no aparelho e devolve `queued`. */
export async function run<R extends ActionResult = ActionResult>(action: Action, ...extra: unknown[]): Promise<R | (ActionResult & { queued?: boolean })> {
  if (typeof action === "function") return (action as (...a: unknown[]) => Promise<R>)(...extra);
  const { name } = action;
  if (name in ONLINE_ACTIONS) {
    if (isOffline()) return { error: "Isto precisa de internet. Tente de novo quando a conexão voltar." };
    return (await call(name, [...action.args, ...extra])) as R;
  }
  const args = prepare(name, [...action.args, ...extra]);
  await ready();
  const waiting = state.items.some((q) => !q.error);
  if (!isOffline() && !waiting) {
    try {
      const result = ((await call(name, args)) ?? {}) as R;
      if (!result.error) afterChange();
      return result;
    } catch (e) {
      if (!isNetworkError(e)) throw e;
      setOffline(true);
    }
  }
  try {
    await enqueue(name, args);
  } catch (e) {
    console.error(e);
    return { error: "Sem internet e sem espaço para guardar no aparelho." };
  }
  // Com itens na frente, entra na fila para respeitar a ordem.
  if (!isOffline()) void flush();
  return { queued: true };
}

/** O último valor marcado sem internet para esta ação, se houver. */
export const queuedValue = (items: Queued[], action: Action): boolean | undefined => {
  if (typeof action === "function") return undefined;
  const last = items.findLast((q) => !q.error && matches(q, action))?.args[action.args.length];
  return typeof last === "boolean" ? last : undefined;
};
/** Já respondido sem internet, sem ter sido desfeito depois. */
export const isAnswered = (items: Queued[], action: Act) => Boolean(items.findLast((q) => !q.error && matches(q, action))?.args[action.args.length]);
export const isQueued = (items: Queued[], action: Action) => typeof action !== "function" && items.some((q) => !q.error && matches(q, action));

let onLocked = () => {};
export const whenLocked = (run: () => void) => { onLocked = run; };

/** Confere a conexão de verdade: o aparelho pode estar no Wi-Fi e sem internet. */
async function online(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const response = await fetch("/api/lock", { cache: "no-store" });
    if (response.status === 401) onLocked();
    setOffline(false);
    return response.ok;
  } catch {
    setOffline(true);
    return false;
  }
}

const nextItem = () => state.items.find((q) => !q.error);

/** Envia a fila em ordem. O que o servidor recusar fica guardado com o motivo, sem travar o resto. */
export async function flush(): Promise<void> {
  await ready();
  const work = async () => {
    await reload();
    if (!(await online())) return;
    let sent = 0;
    // O que entrar na fila durante o envio também vai nesta rodada.
    for (let item = nextItem(); item; item = nextItem()) {
      set({ sending: true });
      try {
        const result = await call(item.name, item.args);
        // A folha pode ter mudado enquanto a versão anterior era enviada.
        await reload();
        const seq = item.seq;
        const now = state.items.find((q) => q.seq === seq);
        if (result?.error) await store("readwrite", (s) => s.put({ ...(now ?? item!), error: result.error }));
        else if (now && now.at === item.at) await store("readwrite", (s) => s.delete(seq));
        sent++;
      } catch (e) {
        if (isNetworkError(e)) setOffline(true);
        else console.error(e);
        break;
      }
      await changed();
    }
    set({ sending: false });
    if (sent) afterChange();
  };
  // Duas abas não podem enviar a mesma fila ao mesmo tempo.
  await (navigator.locks ? navigator.locks.request("meu-dia-envio", { ifAvailable: true }, (lock) => (lock ? work() : undefined)) : work());
}

export async function discard(seq: number) {
  await store("readwrite", (s) => s.delete(seq));
  await changed();
}

export async function retry(item: Queued) {
  await store("readwrite", (s) => s.put({ ...item, error: undefined }));
  await changed();
  await flush();
}
