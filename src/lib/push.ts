import { createHash } from "node:crypto";
import { FRASES } from "@/data/apoio";
import { dueItems } from "./alarm";
import { fill } from "./cheer";
import { hhmm, nowLocal } from "./dates";
import { isQuiet, NOTIFY_DEFAULT, phraseList, type NotifySettings } from "./notify";
import { occursOn, type Rule } from "./recurrence";
import type { AlarmKind } from "./ring";
import { isWater } from "./water";

export type Device = { endpoint: string; p256dh: string; auth: string };
export type PushPerson = {
  user_id: string; name: string; settings: NotifySettings | null; devices: Device[]; test?: string | null;
  reminders: (Rule & { id: string; title: string; kind: string; done: boolean })[];
  tasks: { id: string; title: string; time: string }[];
  /** Só os despertadores que tocam hoje. */
  alarms: { id: string; title: string; kind: AlarmKind; time: string }[];
  /** Computadores ligados nos últimos minutos. */
  computers?: { id: number; name: string; at: string }[];
};
export type Push = { key: string; tag: string; title: string; body: string; url: string };

/** Quantas vezes o celular chama pelo mesmo item: na hora e mais duas. Com o app aberto, ele insiste até marcar. */
const TIMES = 3;
/** Quantas vezes o despertador chama, uma por minuto. O de acordar insiste mais. */
const ALARM_CALLS: Record<AlarmKind, number> = { acordar: 5, dormir: 2, geral: 2 };
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const pick = <T>(list: readonly T[], random: () => number) => list[Math.floor(random() * list.length)];

/** Só os serviços de aviso dos navegadores: o servidor não manda nada para outro endereço. */
export function isPushService(endpoint: string): boolean {
  try {
    const { protocol, hostname, port } = new URL(endpoint);
    return protocol === "https:" && !port && (["web.push.apple.com", "fcm.googleapis.com", "updates.push.services.mozilla.com"].includes(hostname) || hostname.endsWith(".notify.windows.com"));
  } catch {
    return false;
  }
}

/** O que precisa chegar no celular agora. A chave muda a cada insistência e identifica o que já saiu. */
export function pushDue(p: PushPerson, now: { date: string; time: string }, random = Math.random): Push[] {
  const s = p.settings ?? NOTIFY_DEFAULT;
  const test: Push[] = p.test ? [{ key: `teste:${p.test}`, tag: "teste", title: "Meu Dia", body: "Funcionou: o aviso chega mesmo com o app fechado.", url: "/notificacoes" }] : [];
  // Despertador foi pedido para essa hora: toca também no silêncio.
  const alarms = p.alarms.flatMap((a): Push[] => {
    const late = minutes(now.time) - minutes(a.time);
    if (late < 0 || late >= ALARM_CALLS[a.kind]) return [];
    return [{
      key: `despertador:${a.id}:${now.date}:${hhmm(a.time)}:${late}`, tag: `despertador:${a.id}:${late}`, url: "/",
      title: s.show_title ? a.title : "Meu Dia", body: `São ${hhmm(a.time)}. Toque para abrir.`,
    }];
  });
  // Saber que ligaram o computador vale também no silêncio.
  const computers = (p.computers ?? []).map((c): Push => ({
    key: `pc:${c.id}`, tag: `pc:${c.name}`, url: "/computadores", title: "Computador ligado", body: `${c.name} foi ligado às ${nowLocal(new Date(c.at)).time}.`,
  }));
  const always = test.concat(alarms, computers);
  if (isQuiet({ quiet_from: s.quiet_from && hhmm(s.quiet_from), quiet_to: s.quiet_to && hhmm(s.quiet_to) }, now.time)) return always;
  const today = p.reminders.filter((r) => occursOn(r, now.date));
  const cups = today.filter((r) => isWater(r.title));
  const items = [
    ...today.filter((r) => !r.done && (r.kind === "leitura_biblica" ? s.reading : s.reminders)).map((r) => ({ kind: "lembrete", id: r.id, title: r.title, time: hhmm(r.time), reading: r.kind === "leitura_biblica" })),
    ...(s.tasks ? p.tasks : []).map((t) => ({ kind: "tarefa", reading: false, id: t.id, title: t.title, time: hhmm(t.time) })),
  ];
  const own = phraseList(s.phrases);
  return always.concat(dueItems(items, now.time).flatMap((i) => {
    const round = Math.floor((minutes(now.time) - minutes(i.time)) / s.every_minutes);
    if (round >= TIMES) return [];
    const phrase = fill(pick(own.length ? own : FRASES[round ? "insiste" : "hora"], random), p.name, i.title);
    const water = isWater(i.title);
    const count = water && cups.length > 1 ? `Copo ${cups.filter((c) => c.done).length + 1} de ${cups.length}. ` : "";
    return [{
      key: `${i.kind}:${i.id}:${now.date}:${i.time}:${round}`, tag: `${i.kind}:${water ? "agua" : i.id}`, url: water ? "/agua" : i.reading ? "/biblia" : "/",
      title: s.show_title ? i.title : "Meu Dia", body: s.show_title ? count + phrase : "Tem algo na hora.",
    }];
  }));
}

/** Segundos que o aviso espera um celular sem internet. Despertador atrasado não serve; o resto ainda vale por 4 horas. */
export const pushWait = (tag: string) => (/^(despertador|teste)/.test(tag) ? 900 : 4 * 3600);
/** Avisos do mesmo item em espera se substituem: ao voltar a internet chega só o último. Limite do serviço: 32 caracteres. */
export const pushTopic = (tag: string) => createHash("sha256").update(tag).digest("base64url").slice(0, 32);

/**
 * Conteúdo no formato declarativo (o número 8030 é a marca dele): o iPhone mostra sozinho,
 * mesmo se o service worker falhar. Os outros navegadores passam por public/sw.js.
 */
export const pushPayload = ({ title, body, tag, url }: Push, site: string) =>
  JSON.stringify({ web_push: 8030, notification: { title, body, tag, lang: "pt-BR", silent: false, navigate: new URL(url, site).href } });
