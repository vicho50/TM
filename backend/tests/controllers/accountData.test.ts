// Spec 027: cambio de contraseña (RF-1 a RF-3, RF-8, RF-9) y de nombre de usuario (RF-4 a RF-6, RF-10).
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
  loginAs,
  rawCookieRequest,
  registerUser,
  signUp,
  withSession,
} from "./helpers.ts";
import type { SignedUp } from "./helpers.ts";
import { fakeMail, lastToken } from "./mailHelpers.ts";

const EMAIL = VALID_REGISTRATION.email;
const OLD = VALID_REGISTRATION.password;
const NEW = "otra-contraseña-segura";
const START = new Date("2026-12-12T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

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
  mail.sent.length = 0;
  const password = (body: object) =>
    withSession(session.agent.post("/api/password/change"), session.csrf).send(body);
  const rename = (username: unknown) =>
    withSession(session.agent.put("/api/users/me/username"), session.csrf).send({ username });
  const me = () => withSession(session.agent.get("/api/auth/me"), session.csrf);
  const login = (value: string) => supertest(app).post("/api/auth/login").send({ email: EMAIL, password: value });
  return { mail, app, session, password, rename, me, login };
}

async function enableMfa(session: SignedUp): Promise<string> {
  await User.updateOne({ _id: session.id }, { $set: { emailVerifiedAt: START } });
  const prepared = await withSession(session.agent.post("/api/mfa/setup"), session.csrf).send({ password: OLD });
  const secret = field(prepared.body, "secret") as string;
  const code = totpCode(secret, Math.floor(current.getTime() / 30_000));
  await withSession(session.agent.post("/api/mfa/enable"), session.csrf).send({ code });
  advance(30_000);
  return secret;
}

describe("edición de la cuenta (spec 027)", () => {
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

  test("las dos rutas exigen sesión y comprobante", async () => {
    const { app } = await setup();
    assert.equal((await supertest(app).post("/api/password/change").send({})).status, 401);
    assert.equal((await supertest(app).put("/api/users/me/username").send({ username: "Otra" })).status, 401);
  });

  test("RF-1, RF-3: cambia la contraseña, mantiene esta sesión y anula las demás", async () => {
    const { app, mail, password, me, login } = await setup();
    const other = await loginAs(app, EMAIL, OLD);
    const response = await password({ currentPassword: OLD, newPassword: NEW });
    assert.equal(response.status, 200);
    assert.deepStrictEqual(response.body, { message: "tu contraseña cambió" });
    assert.equal((await me()).status, 200);
    assert.equal((await rawCookieRequest(app, "get", "/api/auth/me", other.cookie, other.csrf)).status, 401);
    assert.equal((await login(OLD)).status, 401);
    assert.equal((await login(NEW)).status, 200);
    assert.deepStrictEqual(mail.sent.map((m) => m.to), [EMAIL]);
  });

  test("funciona sin envío de correos", async () => {
    const app = await authApp();
    const session = await signUp(app);
    const response = await withSession(session.agent.post("/api/password/change"), session.csrf).send({
      currentPassword: OLD,
      newPassword: NEW,
    });
    assert.equal(response.status, 200);
  });

  test("RF-2: con la contraseña actual mala no cambia nada", async () => {
    const { password, login } = await setup();
    for (const currentPassword of ["mala-mala", undefined, 12345678]) {
      const response = await password({ currentPassword, newPassword: NEW });
      assert.equal(response.status, 400);
      assert.deepStrictEqual(response.body, { error: "la contraseña actual no es correcta" });
    }
    assert.equal((await login(OLD)).status, 200);
  });

  test("RF-1: la nueva cumple las reglas del registro; RF-8: y es distinta", async () => {
    const { password } = await setup();
    assert.deepStrictEqual((await password({ currentPassword: OLD, newPassword: "corta" })).body, {
      error: "la contraseña debe tener al menos 8 caracteres",
    });
    assert.deepStrictEqual((await password({ currentPassword: OLD })).body, { error: "falta la contraseña" });
    assert.deepStrictEqual((await password({ currentPassword: OLD, newPassword: OLD })).body, {
      error: "la contraseña nueva debe ser distinta de la actual",
    });
  });

  test("RF-9: con segundo factor exige un código", async () => {
    const { session, password } = await setup();
    const secret = await enableMfa(session);
    const without = await password({ currentPassword: OLD, newPassword: NEW });
    assert.deepStrictEqual(without.body, { error: "el código no es válido" });
    const code = totpCode(secret, Math.floor(current.getTime() / 30_000));
    assert.equal((await password({ currentPassword: OLD, newPassword: NEW, code })).status, 200);
  });

  test("cambiar la contraseña anula los enlaces pendientes de recuperación y de cambio de correo", async () => {
    const { app, mail, session, password } = await setup();
    await supertest(app).post("/api/password/forgot").send({ email: EMAIL });
    const reset = lastToken(mail, EMAIL, "/restablecer");
    await withSession(session.agent.post("/api/email/change"), session.csrf).send({
      email: "nuevo@example.com",
      password: OLD,
    });
    const change = lastToken(mail, "nuevo@example.com", "/correo/confirmar");
    await password({ currentPassword: OLD, newPassword: NEW });
    const usedReset = await supertest(app).post("/api/password/reset").send({ token: reset, password: "una-mas-larga" });
    assert.equal(usedReset.status, 400);
    assert.equal((await supertest(app).post("/api/email/change/confirm").send({ token: change })).status, 400);
  });

  test("RF-4, RF-6: cambia el nombre de usuario y conserva lo demás", async () => {
    const { session, rename, me } = await setup();
    await User.updateOne({ _id: session.id }, { $set: { availability: ["1-20"] } });
    const response = await rename("  Ana.Nueva ");
    assert.equal(response.status, 200);
    assert.equal(field(response.body, "username"), "Ana.Nueva");
    assert.equal(field(response.body, "email"), EMAIL);
    assert.equal(field((await me()).body, "username"), "Ana.Nueva");
    assert.deepStrictEqual((await User.findById(session.id).lean())?.availability, ["1-20"]);
  });

  test("RF-4: las reglas del registro", async () => {
    const { rename } = await setup();
    assert.deepStrictEqual((await rename("ab")).body, { error: "el nombre de usuario debe tener entre 3 y 24 caracteres" });
    assert.deepStrictEqual((await rename("con espacio")).body, {
      error: "el nombre de usuario solo admite letras, dígitos, punto, guion y guion bajo",
    });
    assert.deepStrictEqual((await rename({ $ne: null })).body, { error: "el nombre de usuario debe ser un texto" });
    assert.deepStrictEqual((await rename("")).body, { error: "falta el nombre de usuario" });
  });

  test("RF-5: un nombre en uso, sin distinguir mayúsculas, se rechaza", async () => {
    const { app, rename, me } = await setup();
    await registerUser(app, { email: "beto@example.com", username: "Beto" });
    const response = await rename("bETO");
    assert.equal(response.status, 400);
    assert.deepStrictEqual(response.body, { error: "ese nombre de usuario ya está en uso" });
    assert.equal(field((await me()).body, "username"), "Ana");
  });

  test("RF-10: una vez cada 30 días; las mayúsculas propias no cuentan", async () => {
    const { rename } = await setup();
    assert.equal((await rename("ANA")).status, 200);
    assert.equal((await rename("Ana2")).status, 200);
    advance(29 * DAY);
    const early = await rename("Ana3");
    assert.equal(early.status, 429);
    assert.deepStrictEqual(early.body, { error: "solo puedes cambiar tu nombre de usuario una vez cada 30 días" });
    assert.equal((await rename("ana2")).status, 200, "solo mayúsculas");
    assert.equal((await rename("ana2")).status, 200, "sin cambios");
    advance(DAY);
    assert.equal((await rename("Ana3")).status, 200);
  });

  test("RF-5: dos a la vez piden el mismo nombre: solo uno lo obtiene", async () => {
    const { app, rename } = await setup();
    const beto = await signUp(app, { email: "beto@example.com", username: "Beto" });
    const [first, secondResponse] = await Promise.all([
      rename("Comun"),
      withSession(beto.agent.put("/api/users/me/username"), beto.csrf).send({ username: "comun" }),
    ]);
    assert.deepStrictEqual([first.status, secondResponse.status].sort(), [200, 400]);
  });

  test("el nombre anterior queda libre de inmediato", async () => {
    const { app, rename } = await setup();
    await rename("Ana2");
    const response = await registerUser(app, { email: "otra@example.com", username: "Ana" });
    assert.equal(response.status, 201);
  });
});
