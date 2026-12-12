// Spec 022: cifrado del secreto y códigos de respaldo (RNF-1, RNF-2).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  createBackupCodes,
  createTotpSecret,
  hashBackupCode,
  openSecret,
  sealSecret,
} from "../../src/services/mfaSecrets.ts";

describe("secretos del segundo factor", () => {
  test("el secreto se cifra y solo abre con la misma clave", () => {
    const secret = createTotpSecret();
    assert.match(secret, /^[A-Z2-7]{32}$/);
    const sealed = sealSecret(secret, "clave-a");
    assert.ok(!sealed.includes(secret));
    assert.notEqual(sealed, sealSecret(secret, "clave-a"));
    assert.equal(openSecret(sealed, "clave-a"), secret);
    assert.equal(openSecret(sealed, "clave-b"), null);
    assert.equal(openSecret("basura", "clave-a"), null);
  });

  test("diez códigos distintos de respaldo; el hash ignora guiones y mayúsculas", () => {
    const { codes, hashes } = createBackupCodes();
    assert.equal(codes.length, 10);
    assert.equal(new Set(codes).size, 10);
    for (const code of codes) assert.match(code, /^[A-Z2-7]{4}(-[A-Z2-7]{4}){3}$/);
    const [first] = codes;
    assert.ok(first !== undefined);
    assert.equal(hashBackupCode(first.toLowerCase().replaceAll("-", " ")), hashes[0]);
    assert.ok(!hashes.join().includes(first.replaceAll("-", "")));
  });
});
