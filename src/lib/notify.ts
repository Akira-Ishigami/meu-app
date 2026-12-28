import type { SupabaseClient } from "@supabase/supabase-js";
import { hhmm } from "./dates";
import type { ToneName } from "./sound";
import { unwrap } from "./supabase/unwrap";

export type NotifySettings = {
  tone: ToneName; every_minutes: number; tasks: boolean; reminders: boolean; reading: boolean;
  show_title: boolean; quiet_from: string | null; quiet_to: string | null; phrases: string;
};
export const NOTIFY_DEFAULT: NotifySettings = {
  tone: "suave", every_minutes: 10, tasks: true, reminders: true, reading: true, show_title: true, quiet_from: null, quiet_to: null, phrases: "",
};

export async function loadNotify(supabase: SupabaseClient): Promise<NotifySettings> {
  const row = unwrap(await supabase.from("notify_settings")
    .select("tone, every_minutes, tasks, reminders, reading, show_title, quiet_from, quiet_to, phrases").maybeSingle<NotifySettings>());
  return row ? { ...row, quiet_from: row.quiet_from && hhmm(row.quiet_from), quiet_to: row.quiet_to && hhmm(row.quiet_to) } : NOTIFY_DEFAULT;
}

/** O horário de silêncio pode virar a noite: das 22:00 às 06:00. */
export const isQuiet = (s: Pick<NotifySettings, "quiet_from" | "quiet_to">, time: string) =>
  !s.quiet_from || !s.quiet_to ? false
    : s.quiet_from <= s.quiet_to ? time >= s.quiet_from && time < s.quiet_to : time >= s.quiet_from || time < s.quiet_to;

export const phraseList = (text: string) => [...new Set(text.split("\n").map((l) => l.trim()).filter(Boolean))];

/** "sem": este navegador não tem notificações (no iPhone, só o app instalado na Tela de Início tem). */
export const notifyPermission = (): NotificationPermission | "sem" =>
  typeof Notification === "undefined" || !("serviceWorker" in navigator) ? "sem" : Notification.permission;

/** Notificação do aparelho. Devolve false se não foi liberada. */
export async function showDevice(title: string, body: string, tag: string): Promise<boolean> {
  if (notifyPermission() !== "granted") return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    await registration.showNotification(title, { body, tag, icon: "/icons/app-192.png", lang: "pt-BR", renotify: true } as NotificationOptions);
    return true;
  } catch {
    return false;
  }
}
