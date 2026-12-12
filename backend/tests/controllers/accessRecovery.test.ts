// Spec 022: cambio de correo (RF-8 a RF-11) y recuperación de cuenta (RF-12, RF-13, RNF-3).
import { after, before, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import supertest from "supertest";
import { totpCode } from "../../src/domain/totp.ts";
import { EmailToken } from "../../src/models/emailToken.ts";
import { User } from "../../src/models/user.ts";
import { connectDatabase } from "../../src/server.ts";
import { clock } from "../../src/utils/clock.ts";
import { testConfig } from "../server/helpers.ts";
import {
  VALID_REGISTRATION,
  authApp,
  closeTestServers,
  rawCookieRequest,
  registerUser,
  signUp,
  withSession,
} from "./helpers.ts";
import type { SignedUp } from "./helpers.ts";
import { fakeMail, lastToken } from "./mailHelpers.ts";

const EMAIL = VALID_REGISTRATION.email;
const PASSWORD = VALID_REGISTRATION.password;
const NEW_EMAIL = "nuevo@example.com";
const NEW_PASSWORD = "clave-nueva-larga";
const CHANGE = "/correo/confirmar";
const SENT = { message: "si el correo está disponible, te enviamos un enlace de confirmación" };
const DENIED = { error: "los datos no permiten recuperar la cuenta" };
const START = new Date("2026-12-12T12:00:00.000Z");

let current = START;
const advance = (ms: number): void => {
  current = new Date(current.getTime() + ms);
};
const field = (body: unknown, key: string): unknown =>
  typeof body === "object" && body !== null ? Reflect.get(body, key) : undefined;

async function setup() {
  const mail = fakeMail();
  const app = await authApp({ mailIntegration: mail.integration });
  const session = await signUp(app);
  await User.updateOne({ _id: session.id }, { $set: { emailVerifiedAt: START } });
  mail.sent.length = 0;
  const change = (body: object) => withSession(session.agent.post("/api/email/change"), session.csrf).send(body);
  const confirm = (token: unknown) => supertest(app).post("/api/email/change/confirm").send({ token });
  const recover = (body: object) => supertest(app).post("/api/auth/recover").send(body);
  const login = (email: string, password: string) =>
    supertest(app).post("/api/auth/login").send({ email, password });
  return { mail, app, session, change, confirm, recover, login };
}

async function enableMfa(session: SignedUp): Promise<{ secret: string; codes: string[] }> {
  const prepared = await withSession(session.agent.post("/api/mfa/setup"), session.csrf).send({ password: PASSWORD });
  const secret = field(prepared.body, "secret") as string;
  const code = totpCode(secret, Math.floor(current.getTime() / 30_000));
  const enabled = await withSession(session.agent.post("/api/mfa/enable"), session.csrf).send({ code });
  advance(30_000);
  return { secret, codes: field(enabled.body, "backupCodes") as string[] };
}

describe("recuperación de acceso (spec 022)", () => {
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

  test("RF-8: exige la contraseña y un correo válido y distinto", async () => {
    const { change } = await setup();
    assert.deepStrictEqual((await change({ email: NEW_EMAIL, password: "mala-mala" })).body, {
      error: "la contraseña no es correcta",
    });
    assert.deepStrictEqual((await change({ email: "sin-arroba", password: PASSWORD })).body, {
      error: "el correo no tiene un formato válido",
    });
    assert.deepStrictEqual((await change({ email: EMAIL.toUpperCase(), password: PASSWORD })).body, {
      error: "ese ya es tu correo",
    });
  });

  test("RF-8: con segundo factor exige además un código", async () => {
    const { session, change } = await setup();
    const { secret } = await enableMfa(session);
    const without = await change({ email: NEW_EMAIL, password: PASSWORD });
    assert.deepStrictEqual(without.body, { error: "el código no es válido" });
    const code = totpCode(secret, Math.floor(current.getTime() / 30_000));
    assert.deepStrictEqual((await change({ email: NEW_EMAIL, password: PASSWORD, code })).body, SENT);
  });

  test("RF-9, RF-11: el correo cambia solo al confirmar, y se avisa al anterior", async () => {
    const { mail, change, confirm, login } = await setup();
    assert.deepStrictEqual((await change({ email: ` ${NEW_EMAIL.toUpperCase()}`, password: PASSWORD })).body, SENT);
    assert.equal((await login(EMAIL, PASSWORD)).status, 200, "hasta confirmar rige el anterior");
    assert.equal((await login(NEW_EMAIL, PASSWORD)).status, 401);
    const token = lastToken(mail, NEW_EMAIL, CHANGE);

    const ok = await confirm(token);
    assert.equal(ok.status, 200);
    assert.equal((await login(EMAIL, PASSWORD)).status, 401);
    const after = await login(NEW_EMAIL, PASSWORD);
    assert.equal(field(after.body, "emailVerified"), true);
    assert.equal(mail.sent.at(-1)?.to, EMAIL);
    assert.equal((await confirm(token)).status, 400, "un solo uso");
  });

  test("RF-10: un correo de otra cuenta responde igual, no envía y no cambia nada", async () => {
    const { app, mail, change } = await setup();
    await registerUser(app, { email: NEW_EMAIL, username: "Beto" });
    mail.sent.length = 0;
    const response = await change({ email: NEW_EMAIL, password: PASSWORD });
    assert.equal(response.status, 200);
    assert.deepStrictEqual(response.body, SENT);
    assert.equal(mail.sent.length, 0);
    assert.equal((await change({ email: NEW_EMAIL, password: PASSWORD })).status, 429, "misma espera que si se envía");
  });

  test("RF-10: si el correo se ocupa antes de confirmar, no cambia", async () => {
    const { app, mail, session, change, confirm } = await setup();
    await change({ email: NEW_EMAIL, password: PASSWORD });
    const token = lastToken(mail, NEW_EMAIL, CHANGE);
    await registerUser(app, { email: NEW_EMAIL, username: "Beto" });
    assert.equal((await confirm(token)).status, 400);
    assert.equal((await User.findById(session.id).lean())?.email, EMAIL);
  });

  test("recuperar la contraseña anula un cambio de correo pendiente", async () => {
    const { app, mail, change, confirm } = await setup();
    await change({ email: NEW_EMAIL, password: PASSWORD });
    const token = lastToken(mail, NEW_EMAIL, CHANGE);
    await supertest(app).post("/api/password/forgot").send({ email: EMAIL });
    const reset = lastToken(mail, EMAIL, "/restablecer");
    await supertest(app).post("/api/password/reset").send({ token: reset, password: NEW_PASSWORD });
    assert.equal((await confirm(token)).status, 400);
  });

  test("RF-12: con un código de respaldo se fijan correo y contraseña nuevos", async () => {
    const { app, mail, session, recover, login } = await setup();
    const { codes } = await enableMfa(session);
    mail.sent.length = 0;
    const response = await recover({ email: EMAIL, code: codes[0], newEmail: NEW_EMAIL, password: NEW_PASSWORD });
    assert.equal(response.status, 200);
    assert.equal(response.headers["set-cookie"], undefined, "no abre sesión");
    assert.equal((await login(EMAIL, PASSWORD)).status, 401);
    const after = await login(NEW_EMAIL, NEW_PASSWORD);
    assert.equal(field(after.body, "mfaRequired"), true, "el segundo factor sigue activo");
    assert.equal((await rawCookieRequest(app, "get", "/api/auth/me", session.cookie, session.csrf)).status, 401);
    assert.deepStrictEqual(mail.sent.map((m) => m.to).sort(), [EMAIL, NEW_EMAIL].sort());
    assert.equal((await User.findById(session.id).lean())?.emailVerifiedAt, null);
    const reused = await recover({ email: NEW_EMAIL, code: codes[0], newEmail: EMAIL, password: PASSWORD });
    assert.deepStrictEqual(reused.body, DENIED);
  });

  test("RF-13, RNF-3: cuenta inexistente, sin segundo factor o código malo responden igual", async () => {
    const { session, recover } = await setup();
    const body = { code: "AAAA-AAAA-AAAA-AAAA", newEmail: NEW_EMAIL, password: NEW_PASSWORD };
    const noMfa = await recover({ email: EMAIL, ...body });
    const unknown = await recover({ email: "nadie@example.com", ...body });
    await enableMfa(session);
    const badCode = await recover({ email: EMAIL, ...body });
    for (const response of [noMfa, unknown, badCode]) {
      assert.equal(response.status, 400);
      assert.deepStrictEqual(response.body, DENIED);
    }
  });

  test("cinco fallos bloquean la recuperación con la misma respuesta, sin bloquear el inicio de sesión", async () => {
    const { session, recover, login } = await setup();
    const { codes } = await enableMfa(session);
    const body = { newEmail: NEW_EMAIL, password: NEW_PASSWORD };
    for (let attempt = 0; attempt < 5; attempt += 1) await recover({ email: EMAIL, code: "nada", ...body });
    const blocked = await recover({ email: EMAIL, code: codes[0], ...body });
    assert.equal(blocked.status, 400);
    assert.deepStrictEqual(blocked.body, DENIED);
    assert.equal((await User.findById(session.id).lean())?.mfaLockedUntil ?? null, null);
    assert.equal((await login(EMAIL, PASSWORD)).status, 200);
    advance(15 * 60_000);
    assert.equal((await recover({ email: EMAIL, code: codes[0], ...body })).status, 200);
  });

  test("el correo nuevo ocupado no gasta el código", async () => {
    const { app, session, recover } = await setup();
    const { codes } = await enableMfa(session);
    await registerUser(app, { email: NEW_EMAIL, username: "Beto" });
    const taken = await recover({ email: EMAIL, code: codes[0], newEmail: NEW_EMAIL, password: NEW_PASSWORD });
    assert.deepStrictEqual(taken.body, { error: "ya existe una cuenta con ese correo" });
    const ok = await recover({ email: EMAIL, code: codes[0], newEmail: "otro@example.com", password: NEW_PASSWORD });
    assert.equal(ok.status, 200);
  });

  test("datos mal formados: 400 sin consultar la cuenta", async () => {
    const { recover } = await setup();
    const short = await recover({ email: EMAIL, code: "x", newEmail: NEW_EMAIL, password: "corta" });
    assert.deepStrictEqual(short.body, { error: "la contraseña debe tener al menos 8 caracteres" });
    const operator = await recover({ email: { $ne: null }, code: "x", newEmail: NEW_EMAIL, password: NEW_PASSWORD });
    assert.deepStrictEqual(operator.body, { error: "el correo debe ser un texto" });
  });
});
