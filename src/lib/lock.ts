import { createHmac, timingSafeEqual } from "node:crypto";
import { LOCK_AFTER_SECONDS, LOGIN_MAX_AGE_DAYS } from "./lock-config";

export const UNLOCK_COOKIE = "md_unlock";
/** Existe só nos aparelhos em que a pessoa ligou o bloqueio. */
export const LOCK_COOKIE = "md_lock";
export const CHALLENGE_COOKIE = "md_challenge";

// Sem maxAge: some ao fechar o navegador ou o app, e ele volta bloqueado.
export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
} as const;

function mac(payload: string) {
  const secret = process.env.LOCK_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("Defina LOCK_SECRET com pelo menos 32 caracteres (veja .env.example).");
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

/** Assina um valor com validade, para o navegador guardar sem poder alterar. */
export function sign(purpose: string, value: string, seconds: number, now = Date.now()) {
  const payload = `${Math.floor(now / 1000) + seconds}.${value}`;
  return `${payload}.${mac(`${purpose}.${payload}`)}`;
}

export function verify(purpose: string, token: string | undefined, now = Date.now()): string | null {
  const [expires, value, signature, extra] = token?.split(".") ?? [];
  if (!expires || !value || !signature || extra !== undefined) return null;
  const expected = Buffer.from(mac(`${purpose}.${expires}.${value}`));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  return Number(expires) > now / 1000 ? value : null;
}

export const unlockToken = (userId: string) => sign("unlock", userId, LOCK_AFTER_SECONDS);
export const isUnlocked = (token: string | undefined, userId: string) => verify("unlock", token) === userId;

export const needsUnlock = (cookie: (name: string) => string | undefined, userId: string) =>
  cookie(LOCK_COOKIE) === "1" && !isUnlocked(cookie(UNLOCK_COOKIE), userId);

/** O Supabase grava no token o momento do login; renovar a sessão não muda esse valor. */
export function loginExpired(amr: unknown, now = Date.now()): boolean {
  const times = (Array.isArray(amr) ? amr : [])
    .map((entry) => Number((entry as { timestamp?: number })?.timestamp))
    .filter(Number.isFinite);
  if (!times.length) return true;
  return now / 1000 - Math.max(...times) > LOGIN_MAX_AGE_DAYS * 86_400;
}
