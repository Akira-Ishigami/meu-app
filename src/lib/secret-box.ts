import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key(purpose: string) {
  const secret = process.env.LOCK_SECRET;
  if (!secret || secret.length < 32) throw new Error("Defina LOCK_SECRET com pelo menos 32 caracteres (veja .env.example).");
  return createHash("sha256").update(`${purpose}.${secret}`).digest();
}

/** Cifra o que vai para o banco: quem ler só o banco não consegue usar. */
export function seal(purpose: string, text: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(purpose), iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

/** Devolve null se foi alterado ou se LOCK_SECRET mudou. */
export function unseal(purpose: string, sealed: string | null): string | null {
  if (!sealed) return null;
  try {
    const data = Buffer.from(sealed, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key(purpose), data.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(data.subarray(12, 28));
    return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
