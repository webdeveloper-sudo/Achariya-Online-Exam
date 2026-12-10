/** Server-only: API keys are stored encrypted (AES-256-GCM), never as plain text. */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

let cached: { from: string; key: Buffer } | null = null;
function masterKey(): Buffer {
  const from = process.env.AI_KEYS_SECRET || process.env.JWT_SECRET;
  if (!from) throw new Error("Set AI_KEYS_SECRET (or JWT_SECRET) on the server before saving API keys.");
  if (cached?.from !== from) cached = { from, key: scryptSync(from, "achariya-ai-keys", 32) };
  return cached.key;
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), data].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

/** Null when the server secret has changed since the key was saved. */
export function decryptSecret(stored: string): string | null {
  try {
    const [, iv, tag, data] = stored.split(".").map((p) => Buffer.from(p, "base64url"));
    const d = createDecipheriv("aes-256-gcm", masterKey(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(data), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
