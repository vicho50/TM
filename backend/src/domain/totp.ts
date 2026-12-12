// Códigos temporales (spec 022, RF-2, RF-3): TOTP del RFC 6238 con SHA-1, 6 dígitos y pasos de 30 s,
// que es lo que entienden las aplicaciones de autenticación. El instante llega como parámetro.
import { createHmac, timingSafeEqual } from "node:crypto";

export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;
/** Pasos de desfase admitidos a cada lado, por el reloj del dispositivo. */
export const TOTP_WINDOW = 1;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += ALPHABET.charAt((value >>> (bits - 5)) & 31);
      bits -= 5;
    }
  }
  return bits > 0 ? output + ALPHABET.charAt((value << (5 - bits)) & 31) : output;
}

export function base32Decode(text: string): Buffer {
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of text) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) continue;
    value = ((value << 5) | index) & 0xfff;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function totpCode(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = digest.readUInt8(digest.length - 1) & 0x0f;
  const number = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(number % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

/**
 * Paso de tiempo del código, o `null` si no vale. `lastStep` es el último ya usado: un código sirve
 * una sola vez (ni él ni uno anterior se aceptan de nuevo).
 */
export function verifyTotp(secret: string, code: string, now: Date, lastStep: number | null): number | null {
  if (code.length !== TOTP_DIGITS) return null;
  const current = Math.floor(now.getTime() / 1000 / TOTP_PERIOD_SECONDS);
  for (let step = current - TOTP_WINDOW; step <= current + TOTP_WINDOW; step += 1) {
    const expected = Buffer.from(totpCode(secret, step));
    const given = Buffer.from(code);
    if (given.length === expected.length && timingSafeEqual(given, expected)) {
      return lastStep !== null && step <= lastStep ? null : step;
    }
  }
  return null;
}

/** Dirección que la aplicación de autenticación lee del código QR. */
export function otpauthUri(secret: string, account: string): string {
  const label = `TeamMatchUp:${encodeURIComponent(account)}`;
  return `otpauth://totp/${label}?secret=${secret}&issuer=TeamMatchUp&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD_SECONDS}`;
}
