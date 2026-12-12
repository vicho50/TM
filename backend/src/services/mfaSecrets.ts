// Secretos del segundo factor (spec 022, RNF-1, RNF-2). Lo que se guarda en la base:
// - el secreto TOTP, cifrado con AES-256-GCM con una clave derivada de `JWT_SECRET` (plan, D-2);
// - de cada código de respaldo, solo su SHA-256 (son 80 bits al azar).
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";
import { BACKUP_CODE_COUNT, normalizeCode } from "../domain/mfaRules.ts";
import { base32Encode } from "../domain/totp.ts";

const IV_BYTES = 12;
const TAG_BYTES = 16;

function encryptionKey(jwtSecret: string): Buffer {
  return Buffer.from(hkdfSync("sha256", jwtSecret, "teammatchup", "mfa-secret-v1", 32));
}

/** Secreto TOTP nuevo: 160 bits en base32. */
export function createTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function sealSecret(secret: string, jwtSecret: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(jwtSecret), iv);
  const body = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

/** `null` si no se puede descifrar (otro `JWT_SECRET` o dato dañado): quedan los códigos de respaldo. */
export function openSecret(sealed: string, jwtSecret: string): string | null {
  try {
    const raw = Buffer.from(sealed, "base64");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(jwtSecret), raw.subarray(0, IV_BYTES));
    decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function hashBackupCode(code: unknown): string {
  return createHash("sha256").update(normalizeCode(code)).digest("hex");
}

/** Códigos legibles (`ABCD-EFGH-IJKL-MNOP`) y sus hashes. */
export function createBackupCodes(): { codes: string[]; hashes: string[] } {
  const codes = Array.from({ length: BACKUP_CODE_COUNT }, () =>
    (base32Encode(randomBytes(10)).match(/.{4}/g) ?? []).join("-"),
  );
  return { codes, hashes: codes.map(hashBackupCode) };
}
