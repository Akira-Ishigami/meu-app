"use client";

import { dropPush, pushKey, savePush } from "./actions/push";
import { notifyPermission } from "./notify";

const SAVED = "meu-dia-aviso-fechado";
const hasPush = () => notifyPermission() === "granted" && "PushManager" in window;

/** Inscreve este aparelho para receber avisos com o app fechado. Pode ser chamado sempre: só trabalha se algo mudou. */
export async function enablePush(): Promise<boolean> {
  if (!hasPush()) return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (subscription && localStorage.getItem(SAVED) === subscription.endpoint) return true;
    if (!subscription) {
      const key = await pushKey();
      if (!key) return false;
      subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    }
    if (!(await savePush(subscription.toJSON()))) return false;
    localStorage.setItem(SAVED, subscription.endpoint);
    return true;
  } catch (error) {
    console.error("[push]", error);
    return false;
  }
}

/** Troca o endereço de aviso deste aparelho por um novo. */
export async function renewPush(): Promise<boolean> {
  await disablePush().catch(console.error);
  return enablePush();
}

/** Ao sair da conta, este aparelho para de receber. */
export async function disablePush() {
  localStorage.removeItem(SAVED);
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  if (!subscription) return;
  await dropPush(subscription.endpoint).catch(console.error);
  await subscription.unsubscribe();
}
