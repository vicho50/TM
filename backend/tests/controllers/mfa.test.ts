// Spec 022: segundo factor de punta a punta (RF-1 a RF-7, RNF-1, RNF-2).
import { after, before, beforeEach, describe, mock, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import supertest from "supertest";
import { totpCode } from "../../src/domain/totp.ts";
import { EmailToken } from "../../src/models/emailToken.ts";
import { User } from "../../src/models/user.ts";
import { connectDatabase } from "../../src/server.ts";
import { CSRF_HEADER, SESSION_COOKIE } from "../../src/services/sessionToken.ts";
import { clock } from "../../src/utils/clock.ts";
import { testConfig } from "../server/helpers.ts";
import {
  VALID_REGISTRATION,
  authApp,
  closeTestServers,
  loginAs,
  rawCookieRequest,
  sessionSetCookie,
  signUp,
  withSession,
} from "./helpers.ts";
import type { SignedUp } from "./helpers.ts";
import { fakeMail, lastToken } from "./mailHelpers.ts";

const EMAIL = VALID_REGISTRATION.email;
const PASSWORD = VALID_REGISTRATION.password;
const START = new Date("2026-12-12T12:00:00.000Z");
const WRONG = { error: "el código no es válido" };
const LOCKED = { error: "demasiados códigos erróneos, inténtalo de nuevo en 15 minutos" };

let current = START;
const advance = (ms: number): void => {
  current = new Date(current.getTime() + ms);
};
const stepNow = (): number => Math.floor(current.getTime() / 30_000);
const field = (body: unknown, key: string): unknown =>
  typeof body === "object" && body !== null ? Reflect.get(body, key) : undefined;
const text = (body: unknown, key: string): string => {
  const value = field(body, key);
  assert.ok(typeof value === "string", `falta ${key}`);
  return value;
};

async function setup({ verified = true } = {}) {
  const mail = fakeMail();
  const app = await authApp({ mailIntegration: mail.integration });
  const session = await signUp(app);
  if (verified) await User.updateOne({ _id: session.id }, { $set: { emailVerifiedAt: START } });
  mail.sent.length = 0;
  return { mail, app, session };
}

const call = (session: SignedUp, method: "get" | "post", path: string, body?: object) => {
  const request = withSession(session.agent[method](path), session.csrf);
  return body === undefined ? request : request.send(body);
};

/** Activa el segundo factor y devuelve el secreto y los códigos de respaldo. */
async function enable(session: SignedUp) {
  const prepared = await call(session, "post", "/api/mfa/setup", { password: PASSWORD });
  assert.equal(prepared.status, 200);
  const secret = text(prepared.body, "secret");
  const enabled = await call(session, "post", "/api/mfa/enable", { code: totpCode(secret, stepNow()) });
  assert.equal(enabled.status, 200);
  const codes = field(enabled.body, "backupCodes") as string[];
  advance(30_000); // el código ya usado no vuelve a servir
  return { secret, codes, response: enabled };
}

async function startLogin(app: Parameters<typeof supertest>[0]) {
  const response = await supertest(app).post("/api/auth/login").send({ email: EMAIL, password: PASSWORD });
  return { response, challenge: text(response.body, "challenge") };
}

const second = (app: Parameters<typeof supertest>[0], challenge: unknown, code: unknown) =>
  supertest(app).post("/api/auth/mfa").send({ challenge, code });

describe("segundo factor (spec 022)", () => {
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

  test("las rutas exigen sesión", async () => {
    const { app } = await setup();
    assert.equal((await supertest(app).get("/api/mfa")).status, 401);
    assert.equal((await supertest(app).post("/api/mfa/setup").send({ password: PASSWORD })).status, 401);
  });

  test("RF-1: sin correo verificado no se puede activar", async () => {
    const { session } = await setup({ verified: false });
    const status = await call(session, "get", "/api/mfa");
    assert.deepStrictEqual(status.body, { enabled: false, backupCodesLeft: 0, emailVerified: false });
    const response = await call(session, "post", "/api/mfa/setup", { password: PASSWORD });
    assert.equal(response.status, 400);
    assert.deepStrictEqual(response.body, { error: "confirma tu correo antes de activar el segundo factor" });
  });

  test("RF-14: preparar exige la contraseña", async () => {
    const { session } = await setup();
    const response = await call(session, "post", "/api/mfa/setup", { password: "no-es-la-clave" });
    assert.equal(response.status, 400);
    assert.deepStrictEqual(response.body, { error: "la contraseña no es correcta" });
  });

  test("RF-2: solo queda activo con un código válido; entrega 10 códigos una sola vez", async () => {
    const { session } = await setup();
    const prepared = await call(session, "post", "/api/mfa/setup", { password: PASSWORD });
    const secret = text(prepared.body, "secret");
    assert.ok(text(prepared.body, "uri").includes(`secret=${secret}`));
    const wrong = await call(session, "post", "/api/mfa/enable", { code: "000000" });
    assert.equal(wrong.status, 400);
    assert.equal(field((await call(session, "get", "/api/mfa")).body, "enabled"), false);

    const ok = await call(session, "post", "/api/mfa/enable", { code: totpCode(secret, stepNow()) });
    assert.equal(ok.status, 200);
    const codes = field(ok.body, "backupCodes") as string[];
    assert.equal(codes.length, 10);
    assert.deepStrictEqual((await call(session, "get", "/api/mfa")).body, {
      enabled: true,
      backupCodesLeft: 10,
      emailVerified: true,
    });

    // RNF-1, RNF-2: ni el secreto ni los códigos quedan legibles en la base ni en la ficha.
    const stored = JSON.stringify(await User.findById(session.id).lean());
    assert.ok(!stored.includes(secret));
    for (const code of codes) assert.ok(!stored.includes(code) && !stored.includes(code.replaceAll("-", "")));
    const me = await call(session, "get", "/api/auth/me");
    assert.ok(!JSON.stringify(me.body).includes(secret));
  });

  test("RF-15: activar deja sin efecto las demás sesiones y mantiene la propia", async () => {
    const { app, session } = await setup();
    const other = await loginAs(app, EMAIL, PASSWORD);
    const { response } = await enable(session);
    assert.ok(sessionSetCookie(response) !== undefined, "reemite la cookie");
    assert.equal((await call(session, "get", "/api/auth/me")).status, 200);
    assert.equal((await rawCookieRequest(app, "get", "/api/auth/me", other.cookie, other.csrf)).status, 401);
  });

  test("RF-3: la contraseña sola no abre sesión; el segundo paso sí", async () => {
    const { app, session } = await setup();
    const { secret } = await enable(session);
    const { response, challenge } = await startLogin(app);
    assert.equal(response.status, 200);
    assert.equal(field(response.body, "mfaRequired"), true);
    assert.equal(response.headers["set-cookie"], undefined);
    assert.equal(response.get(CSRF_HEADER), undefined);
    assert.equal(field(response.body, "email"), undefined);

    // El desafío no sirve como sesión.
    const asSession = await supertest(app)
      .get("/api/auth/me")
      .set("Cookie", `${SESSION_COOKIE}=${challenge}`)
      .set(CSRF_HEADER, "x");
    assert.equal(asSession.status, 401);

    const done = await second(app, challenge, totpCode(secret, stepNow()));
    assert.equal(done.status, 200);
    assert.equal(field(done.body, "email"), EMAIL);
    assert.ok(sessionSetCookie(done) !== undefined && done.get(CSRF_HEADER) !== undefined);
  });

  test("RF-3: un desafío falso o ausente no sirve, y un código no se reutiliza", async () => {
    const { app, session } = await setup();
    const { secret } = await enable(session);
    const code = totpCode(secret, stepNow());
    const bad = await second(app, "no-es-un-desafio", code);
    assert.equal(bad.status, 401);
    assert.deepStrictEqual(bad.body, { error: "vuelve a escribir tu correo y contraseña" });

    const first = await startLogin(app);
    assert.equal((await second(app, first.challenge, code)).status, 200);
    const again = await startLogin(app);
    assert.deepStrictEqual((await second(app, again.challenge, code)).body, WRONG);
  });

  test("RF-4: cinco códigos erróneos bloquean 15 minutos", async () => {
    const { app, session } = await setup();
    const { secret } = await enable(session);
    const { challenge } = await startLogin(app);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      assert.deepStrictEqual((await second(app, challenge, "000000")).body, WRONG);
    }
    const fifth = await second(app, challenge, "000000");
    assert.equal(fifth.status, 429);
    assert.deepStrictEqual(fifth.body, LOCKED);
    const blocked = await second(app, challenge, totpCode(secret, stepNow()));
    assert.equal(blocked.status, 429);

    advance(15 * 60_000);
    const later = await startLogin(app);
    assert.equal((await second(app, later.challenge, totpCode(secret, stepNow()))).status, 200);
  });

  test("RF-4: los intentos simultáneos no pasan del límite", async () => {
    const { app, session } = await setup();
    await enable(session);
    const { challenge } = await startLogin(app);
    const responses = await Promise.all(Array.from({ length: 12 }, () => second(app, challenge, "000000")));
    assert.ok(responses.filter((r) => r.status === 400).length <= 4);
    assert.ok(responses.every((r) => r.status === 400 || r.status === 429));
    assert.ok((await User.findById(session.id).lean())?.mfaLockedUntil);
  });

  test("RF-5: un código de respaldo sirve una vez y avisa por correo", async () => {
    const { app, mail, session } = await setup();
    const { codes } = await enable(session);
    const code = codes[0] ?? "";
    const first = await startLogin(app);
    assert.equal((await second(app, first.challenge, code.toLowerCase())).status, 200);
    assert.equal(mail.sent.at(-1)?.to, EMAIL);
    assert.match(mail.sent.at(-1)?.text ?? "", /quedan 9/);
    const again = await startLogin(app);
    assert.deepStrictEqual((await second(app, again.challenge, code)).body, WRONG);
    assert.equal(field((await call(session, "get", "/api/mfa")).body, "backupCodesLeft"), 9);
  });

  test("RF-5: dos usos simultáneos del mismo código: entra uno solo", async () => {
    const { app, session } = await setup();
    const { codes } = await enable(session);
    const { challenge } = await startLogin(app);
    const responses = await Promise.all([1, 2].map(() => second(app, challenge, codes[0])));
    assert.deepStrictEqual(responses.map((r) => r.status).sort(), [200, 400]);
  });

  test("RF-6: regenerar exige contraseña y código, e invalida los anteriores", async () => {
    const { app, session } = await setup();
    const { secret, codes } = await enable(session);
    const code = () => totpCode(secret, stepNow());
    const noPassword = await call(session, "post", "/api/mfa/backup-codes", { password: "mala-mala", code: code() });
    assert.equal(noPassword.status, 400);
    const noCode = await call(session, "post", "/api/mfa/backup-codes", { password: PASSWORD, code: "000000" });
    assert.deepStrictEqual(noCode.body, WRONG);
    const ok = await call(session, "post", "/api/mfa/backup-codes", { password: PASSWORD, code: code() });
    assert.equal(ok.status, 200);
    assert.equal((field(ok.body, "backupCodes") as string[]).length, 10);
    const { challenge } = await startLogin(app);
    assert.deepStrictEqual((await second(app, challenge, codes[0])).body, WRONG);
  });

  test("RF-6: desactivar exige contraseña y código; después se entra como antes", async () => {
    const { app, session } = await setup();
    const { codes } = await enable(session);
    const bad = await call(session, "post", "/api/mfa/disable", { password: PASSWORD, code: "000000" });
    assert.equal(bad.status, 400);
    const ok = await call(session, "post", "/api/mfa/disable", { password: PASSWORD, code: codes[1] });
    assert.equal(ok.status, 200);
    const login = await loginAs(app, EMAIL, PASSWORD);
    assert.equal(field(login.response.body, "email"), EMAIL);
  });

  test("RF-7: tras recuperar la contraseña el segundo factor sigue activo", async () => {
    const { app, mail, session } = await setup();
    await enable(session);
    await supertest(app).post("/api/password/forgot").send({ email: EMAIL });
    const token = lastToken(mail, EMAIL, "/restablecer");
    await supertest(app).post("/api/password/reset").send({ token, password: "clave-nueva-larga" });
    const login = await supertest(app).post("/api/auth/login").send({ email: EMAIL, password: "clave-nueva-larga" });
    assert.equal(field(login.body, "mfaRequired"), true);
  });
});
