// Spec 022: TOTP contra los vectores del RFC 6238 (SHA-1) y reglas de bloqueo (RF-2 a RF-4).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { base32Decode, base32Encode, otpauthUri, totpCode, verifyTotp } from "../../src/domain/totp.ts";
import { MFA_LOCK_MS, isLocked, lockUntil, normalizeCode } from "../../src/domain/mfaRules.ts";

// Secreto de los vectores del RFC 6238: "12345678901234567890".
const SECRET = base32Encode(Buffer.from("12345678901234567890"));
const at = (seconds: number): Date => new Date(seconds * 1000);

describe("base32 (RFC 4648, sin relleno)", () => {
  test("ida y vuelta", () => {
    assert.equal(SECRET, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    assert.equal(base32Decode(SECRET).toString(), "12345678901234567890");
  });
});

describe("TOTP (RFC 6238, 6 dígitos)", () => {
  test("vectores del RFC", () => {
    const vectors: [number, string][] = [
      [59, "287082"],
      [1111111109, "081804"],
      [1111111111, "050471"],
      [1234567890, "005924"],
      [2000000000, "279037"],
    ];
    for (const [seconds, code] of vectors) assert.equal(totpCode(SECRET, Math.floor(seconds / 30)), code);
  });

  test("acepta un paso de desfase y devuelve el paso usado", () => {
    const step = Math.floor(1111111109 / 30);
    for (const offset of [-1, 0, 1]) {
      assert.equal(verifyTotp(SECRET, totpCode(SECRET, step + offset), at(1111111109), null), step + offset);
    }
    for (const offset of [-2, 2]) {
      assert.equal(verifyTotp(SECRET, totpCode(SECRET, step + offset), at(1111111109), null), null);
    }
  });

  test("un código ya usado, o anterior al último, no se acepta", () => {
    const step = Math.floor(59 / 30);
    assert.equal(verifyTotp(SECRET, "287082", at(59), step), null);
    assert.equal(verifyTotp(SECRET, "287082", at(59), step - 1), step);
  });

  test("lo que no son 6 dígitos no se acepta", () => {
    for (const code of ["", "28708", "2870820", "abcdef"]) assert.equal(verifyTotp(SECRET, code, at(59), null), null);
  });

  test("dirección otpauth para la aplicación", () => {
    assert.equal(
      otpauthUri(SECRET, "ana@example.com"),
      `otpauth://totp/TeamMatchUp:ana%40example.com?secret=${SECRET}&issuer=TeamMatchUp&algorithm=SHA1&digits=6&period=30`,
    );
  });
});

describe("bloqueo y normalización (RF-4)", () => {
  const now = at(1000);
  test("el bloqueo dura 15 minutos", () => {
    assert.equal(lockUntil(now).getTime() - now.getTime(), MFA_LOCK_MS);
    assert.equal(MFA_LOCK_MS, 15 * 60_000);
  });
  test("bloqueado hasta justo antes de lockedUntil", () => {
    assert.equal(isLocked(null, now), false);
    assert.equal(isLocked(undefined, now), false);
    assert.equal(isLocked(at(1001), now), true);
    assert.equal(isLocked(at(1000), now), false);
  });
  test("los códigos admiten espacios, guiones y minúsculas", () => {
    assert.equal(normalizeCode(" 123 456 "), "123456");
    assert.equal(normalizeCode("abcd-efgh-ijkl-mnop"), "ABCDEFGHIJKLMNOP");
    assert.equal(normalizeCode(123456), "");
  });
});
