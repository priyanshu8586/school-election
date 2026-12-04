import "server-only";
import { vaultSecret } from "@/lib/database/service";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Encrypts a student's password so an authorised admin can read it back later.
 * Key: PASSWORD_VAULT_KEY if set, otherwise derived from the service-role key.
 * Changing the key makes older stored passwords unreadable (they show as "—").
 */
function key(): Buffer | null {
  const secret = vaultSecret();
  return secret ? createHash("sha256").update(`student-password-vault:${secret}`).digest() : null;
}

export function encryptPassword(plain: string): string | null {
  const k = key();
  if (!k) return null;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}

export function decryptPassword(blob: string): string | null {
  try {
    const k = key();
    if (!k) return null;
    const raw = Buffer.from(blob, "base64");
    const d = createDecipheriv("aes-256-gcm", k, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch { return null; }
}
