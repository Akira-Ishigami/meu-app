"use client";

import { startAuthentication, type PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { LOCK_AFTER_SECONDS } from "@/lib/lock-config";

// Desbloqueio sem internet. Protege as telas guardadas de quem pegar o aparelho;
// para enviar qualquer coisa, o servidor continua exigindo o desbloqueio dele.
const PASSWORD = "meu-dia-senha";
const TYPED = "meu-dia-senha-digitada";
const KEYS = "meu-dia-biometria";
const TRIES = "meu-dia-tentativas";
const USED = "meu-dia-uso";
const ON = "meu-dia-bloqueio";
const ROUNDS = 600_000;

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

async function digest(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return encode(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: ROUNDS }, key, 256)));
}

async function record(password: string) {
  const salt = encode(crypto.getRandomValues(new Uint8Array(16)));
  return JSON.stringify({ salt, hash: await digest(password, salt) });
}

/** Guarda só um código derivado da senha, nunca a senha. */
export const rememberPassword = async (password: string) => localStorage.setItem(PASSWORD, await record(password));

/** No login ainda não se sabe se a senha está certa: vale quando o app abrir. */
let holding: Promise<void> | undefined;
export const holdPassword = (password: string) => (holding = record(password).then((r) => sessionStorage.setItem(TYPED, r)));
export async function confirmPassword() {
  // O código leva um instante para ficar pronto e o app pode abrir antes.
  await holding;
  const typed = sessionStorage.getItem(TYPED);
  if (typed) localStorage.setItem(PASSWORD, typed);
  sessionStorage.removeItem(TYPED);
}

export const rememberKeys = ({ rpId, allowCredentials }: PublicKeyCredentialRequestOptionsJSON) =>
  localStorage.setItem(KEYS, JSON.stringify({ rpId, allowCredentials }));

export function forgetLock() {
  [PASSWORD, KEYS, TRIES].forEach((k) => localStorage.removeItem(k));
}

export async function unlockWithPassword(password: string) {
  const saved = localStorage.getItem(PASSWORD);
  if (!saved) throw new Error("Para abrir sem internet, desbloqueie com a senha uma vez com internet neste aparelho.");
  const tries = JSON.parse(localStorage.getItem(TRIES) ?? "[]").filter((t: number) => Date.now() - t < 60_000);
  if (tries.length >= 5) throw new Error("Muitas tentativas. Espere um minuto.");
  const { salt, hash } = JSON.parse(saved);
  if ((await digest(password, salt)) !== hash) {
    localStorage.setItem(TRIES, JSON.stringify([...tries, Date.now()]));
    throw new Error("Senha incorreta.");
  }
  localStorage.removeItem(TRIES);
}

export async function unlockWithKey() {
  const saved = localStorage.getItem(KEYS);
  if (!saved) throw new Error("Para usar a biometria sem internet, use-a uma vez com internet neste aparelho.");
  await startAuthentication({
    optionsJSON: { ...JSON.parse(saved), challenge: encode(crypto.getRandomValues(new Uint8Array(32))), userVerification: "required" },
  });
}

/** Cópia da escolha das Configurações, para valer também sem internet. */
export const rememberLock = (on: boolean) => (on ? localStorage.setItem(ON, "1") : localStorage.removeItem(ON));
export const lockIsOn = () => localStorage.getItem(ON) === "1";

// Some ao fechar o app, como a liberação do servidor.
export const markUse = () => sessionStorage.setItem(USED, String(Date.now()));
/** Sem bloqueio ligado neste aparelho, nunca é preciso desbloquear. */
export const usedRecently = () => !lockIsOn() || Date.now() - Number(sessionStorage.getItem(USED) ?? 0) < LOCK_AFTER_SECONDS * 1000;
export const clearUse = () => sessionStorage.removeItem(USED);
