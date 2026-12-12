// Spec 021: enlaces de un solo uso contra la base de prueba (RF-3, RF-5, RF-6, RNF-2).
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { EmailToken } from "../../src/models/emailToken.ts";
import { connectDatabase } from "../../src/server.ts";
import { consumeToken, deleteTokens, issueToken, releaseToken } from "../../src/services/emailTokens.ts";
import { testConfig } from "../server/helpers.ts";

const USER = "507f1f77bcf86cd799439011";
const NOW = new Date("2026-12-12T12:00:00.000Z");
const after_ = (ms: number): Date => new Date(NOW.getTime() + ms);

async function issued(purpose: "verify" | "reset", now = NOW, user = USER): Promise<string> {
  const result = await issueToken(user, purpose, now);
  assert.ok(result.ok, "se esperaba un enlace");
  return result.token;
}

describe("services/emailTokens (spec 021)", () => {
  before(async () => {
    await connectDatabase(testConfig().db);
    await EmailToken.init();
  });
  beforeEach(async () => {
    await EmailToken.deleteMany({});
  });
  after(async () => {
    await mongoose.disconnect();
  });

  test("se usa una sola vez y la base no guarda el token en claro (RNF-2)", async () => {
    const token = await issued("verify");
    const stored = await EmailToken.findOne().lean();
    assert.ok(stored !== null);
    assert.ok(!JSON.stringify(stored).includes(token));
    assert.equal(await consumeToken(token, "verify", NOW), USER);
    assert.equal(await consumeToken(token, "verify", NOW), null);
  });

  test("dos consumos simultáneos: gana uno", async () => {
    const token = await issued("reset");
    const results = await Promise.all([consumeToken(token, "reset", NOW), consumeToken(token, "reset", NOW)]);
    assert.deepStrictEqual(results.sort(), [USER, null].sort());
  });

  test("no sirve con otro propósito, caducado, ni con un texto cualquiera", async () => {
    const token = await issued("reset");
    assert.equal(await consumeToken(token, "verify", NOW), null);
    assert.equal(await consumeToken(token, "reset", after_(30 * 60_000)), null);
    for (const bad of ["x", "", null, { $ne: null }]) assert.equal(await consumeToken(bad, "reset", NOW), null);
    assert.equal(await consumeToken(token, "reset", after_(30 * 60_000 - 1)), USER);
  });

  test("RF-6: antes de 60 s no emite otro y dice cuánto falta", async () => {
    await issued("verify");
    assert.deepStrictEqual(await issueToken(USER, "verify", after_(20_000)), { ok: false, retryAfterSeconds: 40 });
    assert.equal(await EmailToken.countDocuments(), 1);
  });

  test("RF-5: pasado el minuto, el nuevo reemplaza al anterior", async () => {
    const first = await issued("verify");
    const second = await issued("verify", after_(60_000));
    assert.equal(await consumeToken(first, "verify", after_(60_000)), null);
    assert.equal(await consumeToken(second, "verify", after_(60_000)), USER);
  });

  test("la espera es por usuario y propósito, y dos emisiones simultáneas dan un solo enlace", async () => {
    await issued("verify");
    await issued("reset");
    await issued("verify", NOW, "507f1f77bcf86cd799439012");
    await EmailToken.deleteMany({});
    const both = await Promise.all([issueToken(USER, "verify", NOW), issueToken(USER, "verify", NOW)]);
    assert.deepStrictEqual(both.map((r) => r.ok).sort(), [false, true]);
  });

  test("liberar permite reintentar; borrar quita todos", async () => {
    const token = await issued("verify");
    await releaseToken(USER, "verify", token);
    await issued("verify", after_(1000));
    await issued("reset");
    await deleteTokens(USER);
    assert.equal(await EmailToken.countDocuments(), 0);
  });
});
