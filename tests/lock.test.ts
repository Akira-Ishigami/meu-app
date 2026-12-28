import { beforeAll, expect, it } from "vitest";
import { isUnlocked, loginExpired, needsUnlock, sign, unlockToken, verify } from "@/lib/lock";

beforeAll(() => { process.env.LOCK_SECRET = "x".repeat(32); });

it("aceita só o próprio usuário e a própria finalidade", () => {
  const token = unlockToken("user-a");
  expect(isUnlocked(token, "user-a")).toBe(true);
  expect(isUnlocked(token, "user-b")).toBe(false);
  expect(isUnlocked(undefined, "user-a")).toBe(false);
  expect(isUnlocked(sign("auth", "user-a", 60), "user-a")).toBe(false);
});

it("recusa token vencido ou alterado", () => {
  const now = Date.now();
  const token = sign("unlock", "a", 300, now);
  expect(verify("unlock", token, now + 299_000)).toBe("a");
  expect(verify("unlock", token, now + 301_000)).toBeNull();
  const [exp, value, mac] = token.split(".");
  expect(verify("unlock", `${Number(exp) + 9999}.${value}.${mac}`, now)).toBeNull();
});

it("pede login depois de 90 dias", () => {
  const now = Date.now();
  const amr = (days: number) => [{ method: "password", timestamp: now / 1000 - days * 86_400 }];
  expect(loginExpired(amr(89), now)).toBe(false);
  expect(loginExpired(amr(91), now)).toBe(true);
  expect(loginExpired(undefined, now)).toBe(true);
});

it("só pede desbloqueio onde o bloqueio foi ligado", () => {
  const cookies = (values: Record<string, string>) => (name: string) => values[name];
  expect(needsUnlock(cookies({}), "a")).toBe(false);
  expect(needsUnlock(cookies({ md_lock: "1" }), "a")).toBe(true);
  expect(needsUnlock(cookies({ md_lock: "1", md_unlock: unlockToken("b") }), "a")).toBe(true);
  expect(needsUnlock(cookies({ md_lock: "1", md_unlock: unlockToken("a") }), "a")).toBe(false);
});
