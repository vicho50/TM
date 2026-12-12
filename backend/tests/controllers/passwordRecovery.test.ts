// Spec 021: recuperación de contraseña de punta a punta con un envío falso (RF-7 a RF-13).
import { after, before, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import supertest from "supertest";
import { EmailToken } from "../../src/models/emailToken.ts";
import { User } from "../../src/models/user.ts";
import { connectDatabase } from "../../src/server.ts";
import { CSRF_HEADER } from "../../src/services/sessionToken.ts";
import { clock } from "../../src/utils/clock.ts";
import { testConfig } from "../server/helpers.ts";
import { VALID_REGISTRATION, authApp, closeTestServers, loginAs, registerUser } from "./helpers.ts";
import { fakeMail, lastToken } from "./mailHelpers.ts";

const EMAIL = VALID_REGISTRATION.email;
const OLD = VALID_REGISTRATION.password;
const NEW = "otra-contraseña-segura";
const RESET = "/restablecer";
const REQUESTED = { message: "si hay una cuenta con ese correo, te enviamos un enlace" };
const INVALID = { error: "el enlace no es válido o ya caducó" };
const START = new Date("2026-12-12T12:00:00.000Z");

let current = START;
const advance = (ms: number): void => {
  current = new Date(current.getTime() + ms);
};

async function setup() {
  const mail = fakeMail();
  const app = await authApp({ mailIntegration: mail.integration });
  await registerUser(app);
  mail.sent.length = 0;
  const forgot = (email: unknown) => supertest(app).post("/api/password/forgot").send({ email });
  const reset = (token: unknown, password: unknown = NEW) =>
    supertest(app).post("/api/password/reset").send({ token, password });
  const login = (password: string) => supertest(app).post("/api/auth/login").send({ email: EMAIL, password });
  return { mail, app, forgot, reset, login };
}

describe("recuperación de contraseña (spec 021)", () => {
  before(async () => {
    await connectDatabase(testConfig().db);
    await User.init();
    await EmailToken.init();
  });
  beforeEach(async () => {
    current = START;
    mock.restoreAll();
    mock.method(clock, "now", () => current);
    await User.deleteMany({});
    await EmailToken.deleteMany({});
  });
  after(async () => {
    mock.restoreAll();
    await closeTestServers();
    await mongoose.disconnect();
  });

  test("RF-7, RF-8: misma respuesta exista o no la cuenta; solo la existente recibe correo", async () => {
    const { mail, forgot } = await setup();
    const known = await forgot(`  ${EMAIL.toUpperCase()} `);
    const unknown = await forgot("nadie@example.com");
    for (const response of [known, unknown]) {
      assert.equal(response.status, 200);
      assert.deepStrictEqual(response.body, REQUESTED);
    }
    assert.deepStrictEqual(mail.sent.map((m) => m.to), [EMAIL]);
  });

  test("sin correo o con un tipo que no es texto → 400", async () => {
    const { forgot } = await setup();
    assert.deepStrictEqual((await forgot("   ")).body, { error: "falta el correo" });
    assert.deepStrictEqual((await forgot({ $ne: null })).body, { error: "el correo debe ser un texto" });
  });

  test("RF-12: dentro de los 60 s responde igual y no envía", async () => {
    const { mail, forgot } = await setup();
    await forgot(EMAIL);
    advance(30_000);
    assert.deepStrictEqual((await forgot(EMAIL)).body, REQUESTED);
    assert.equal(mail.sent.length, 1);
    advance(30_000);
    await forgot(EMAIL);
    assert.equal(mail.sent.length, 2);
  });

  test("RF-9, RF-11: cambia la contraseña y avisa al correo", async () => {
    const { mail, forgot, reset, login } = await setup();
    await forgot(EMAIL);
    const response = await reset(lastToken(mail, EMAIL, RESET));
    assert.equal(response.status, 200);
    assert.deepStrictEqual(response.body, { message: "tu contraseña cambió" });
    assert.equal((await login(OLD)).status, 401);
    assert.equal((await login(NEW)).status, 200);
    assert.equal(mail.sent.at(-1)?.subject, "TeamMatchUp: tu contraseña cambió");
  });

  test("RF-11: las sesiones abiertas dejan de servir y una nueva funciona", async () => {
    const { mail, app, forgot, reset } = await setup();
    const before_ = await loginAs(app, EMAIL, OLD);
    await forgot(EMAIL);
    await reset(lastToken(mail, EMAIL, RESET));
    const stale = await before_.agent.get("/api/auth/me").set(CSRF_HEADER, before_.csrf);
    assert.equal(stale.status, 401);
    assert.deepStrictEqual(stale.body, { error: "token inválido" });
    const fresh = await loginAs(app, EMAIL, NEW);
    assert.equal((await fresh.agent.get("/api/auth/me").set(CSRF_HEADER, fresh.csrf)).status, 200);
  });

  test("RF-9: una contraseña inválida no gasta el enlace", async () => {
    const { mail, forgot, reset } = await setup();
    await forgot(EMAIL);
    const token = lastToken(mail, EMAIL, RESET);
    assert.deepStrictEqual((await reset(token, "corta")).body, {
      error: "la contraseña debe tener al menos 8 caracteres",
    });
    assert.equal((await reset(token, "ñ".repeat(37))).status, 400);
    assert.equal((await reset(token)).status, 200);
  });

  test("RF-10: usado, caducado, reemplazado o inexistente no cambia la contraseña", async () => {
    const { mail, forgot, reset, login } = await setup();
    await forgot(EMAIL);
    const first = lastToken(mail, EMAIL, RESET);
    advance(60_000);
    await forgot(EMAIL);
    const second = lastToken(mail, EMAIL, RESET);
    assert.deepStrictEqual((await reset(first)).body, INVALID);
    assert.deepStrictEqual((await reset("x".repeat(43))).body, INVALID);
    advance(30 * 60_000);
    assert.deepStrictEqual((await reset(second)).body, INVALID);
    assert.equal((await login(OLD)).status, 200);
  });

  test("dos restablecimientos simultáneos con el mismo enlace: solo uno", async () => {
    const { mail, forgot, reset } = await setup();
    await forgot(EMAIL);
    const token = lastToken(mail, EMAIL, RESET);
    const statuses = (await Promise.all([reset(token), reset(token, "tercera-clave-segura")])).map((r) => r.status);
    assert.deepStrictEqual(statuses.sort(), [200, 400]);
  });

  test("un enlace de verificación no sirve para restablecer", async () => {
    const mail = fakeMail();
    const app = await authApp({ mailIntegration: mail.integration });
    await registerUser(app);
    const token = lastToken(mail, EMAIL, "/verificar/correo");
    assert.equal((await supertest(app).post("/api/password/reset").send({ token, password: NEW })).status, 400);
  });

  test("RF-13: sin envío configurado, 503", async () => {
    const app = await authApp();
    for (const path of ["/api/password/forgot", "/api/password/reset"]) {
      const response = await supertest(app).post(path).send({ email: EMAIL });
      assert.equal(response.status, 503);
      assert.deepStrictEqual(response.body, { error: "el envío de correos no está disponible" });
    }
  });

  test("al eliminar la cuenta se borran sus enlaces", async () => {
    const { app, forgot } = await setup();
    await forgot(EMAIL);
    const session = await loginAs(app, EMAIL, OLD);
    assert.equal((await session.agent.delete("/api/users/me").set(CSRF_HEADER, session.csrf)).status, 204);
    assert.equal(await EmailToken.countDocuments(), 0);
  });
});
