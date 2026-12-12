// Spec 021: plazos, espera entre envíos y forma del token (RF-3, RF-6, RF-12, RNF-1).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  RESEND_COOLDOWN_MS,
  isExpired,
  isTokenShape,
  secondsUntilResend,
  tokenExpiry,
} from "../../src/domain/emailToken.ts";

const NOW = new Date("2026-12-12T12:00:00.000Z");
const after = (ms: number): Date => new Date(NOW.getTime() + ms);

describe("plazos de los enlaces (RNF-1)", () => {
  test("la verificación vale 24 horas y la recuperación 30 minutos", () => {
    assert.equal(tokenExpiry("verify", NOW).getTime(), after(24 * 3600_000).getTime());
    assert.equal(tokenExpiry("reset", NOW).getTime(), after(30 * 60_000).getTime());
  });

  test("caduca justo en expiresAt, no antes", () => {
    const expiresAt = tokenExpiry("reset", NOW);
    assert.equal(isExpired(expiresAt, after(30 * 60_000 - 1)), false);
    assert.equal(isExpired(expiresAt, after(30 * 60_000)), true);
  });
});

describe("espera entre envíos (RF-6, RF-12)", () => {
  test("cuenta los segundos que faltan, redondeando hacia arriba", () => {
    assert.equal(RESEND_COOLDOWN_MS, 60_000);
    assert.equal(secondsUntilResend(NOW, NOW), 60);
    assert.equal(secondsUntilResend(NOW, after(59_001)), 1);
    assert.equal(secondsUntilResend(NOW, after(60_000)), 0);
    assert.equal(secondsUntilResend(NOW, after(120_000)), 0);
  });
});

describe("forma del token", () => {
  test("43 caracteres base64url", () => {
    assert.equal(isTokenShape("A".repeat(43)), true);
    assert.equal(isTokenShape("a-_0".repeat(10) + "abc"), true);
    for (const value of ["", "A".repeat(42), "A".repeat(44), "A".repeat(42) + "=", 43, null, undefined, {}]) {
      assert.equal(isTokenShape(value), false, String(value));
    }
  });
});
