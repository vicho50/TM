// Spec 021: verificación de correo de punta a punta con un envío falso (RF-1 a RF-6, RF-13,
// RF-15, RF-16).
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
import { PUBLIC_URL, fakeMail, lastToken } from "./mailHelpers.ts";

const EMAIL = VALID_REGISTRATION.email;
const PASSWORD = VALID_REGISTRATION.password;
const VERIFY = "/verificar/correo";
const START = new Date("2026-12-12T12:00:00.000Z");

let current = START;
const advance = (ms: number): void => {
  current = new Date(current.getTime() + ms);
};

async function setup() {
  const mail = fakeMail();
  const app = await authApp({ mailIntegration: mail.integration });
  await registerUser(app);
  const session = await loginAs(app, EMAIL, PASSWORD);
  const resend = () => session.agent.post("/api/email/verification").set(CSRF_HEADER, session.csrf);
  const me = () => session.agent.get("/api/auth/me").set(CSRF_HEADER, session.csrf);
  const confirm = (token: unknown) => supertest(app).post("/api/email/verification/confirm").send({ token });
  return { mail, app, session, resend, me, confirm };
}

describe("verificación de correo (spec 021)", () => {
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

  test("RF-1: registrarse envía el enlace y deja el correo sin verificar", async () => {
    const { mail, me } = await setup();
    assert.equal(mail.sent.length, 1);
    assert.equal(mail.sent[0]?.to, EMAIL);
    assert.ok(mail.sent[0]?.text.includes(`${PUBLIC_URL}${VERIFY}#`));
    assert.equal((await me()).body.emailVerified, false);
  });

  test("RF-2, RF-3: el enlace verifica una sola vez", async () => {
    const { mail, me, confirm } = await setup();
    const token = lastToken(mail, EMAIL, VERIFY);
    assert.deepStrictEqual((await confirm(token)).body, { message: "tu correo quedó verificado" });
    assert.equal((await me()).body.emailVerified, true);
    const again = await confirm(token);
    assert.equal(again.status, 400);
    assert.deepStrictEqual(again.body, { error: "el enlace no es válido o ya caducó" });
  });

  test("RF-3: caducado, inexistente o mal formado no cambia nada", async () => {
    const { mail, me, confirm } = await setup();
    const token = lastToken(mail, EMAIL, VERIFY);
    for (const bad of ["x".repeat(43), "", { $ne: null }, undefined]) assert.equal((await confirm(bad)).status, 400);
    advance(24 * 3600_000);
    assert.equal((await confirm(token)).status, 400);
    assert.equal((await me()).body.emailVerified, false);
  });

  test("RF-3: el enlace de un usuario eliminado no sirve", async () => {
    const { mail, confirm } = await setup();
    await User.deleteMany({});
    assert.equal((await confirm(lastToken(mail, EMAIL, VERIFY))).status, 400);
  });

  test("RF-5, RF-6: reenviar espera 60 s e invalida el enlace anterior", async () => {
    const { mail, resend, confirm } = await setup();
    const first = lastToken(mail, EMAIL, VERIFY);
    advance(15_000);
    const early = await resend();
    assert.equal(early.status, 429);
    assert.equal(early.headers["retry-after"], "45");
    assert.deepStrictEqual(early.body, { error: "espera 45 segundos antes de pedir otro correo" });
    advance(45_000);
    assert.equal((await resend()).status, 200);
    assert.equal(mail.sent.length, 2);
    assert.equal((await confirm(first)).status, 400);
    assert.equal((await confirm(lastToken(mail, EMAIL, VERIFY))).status, 200);
  });

  test("RF-6: dos reenvíos simultáneos envían uno solo", async () => {
    const { mail, resend } = await setup();
    advance(60_000);
    const statuses = (await Promise.all([resend(), resend()])).map((r) => r.status).sort();
    assert.deepStrictEqual(statuses, [200, 429]);
    assert.equal(mail.sent.length, 2);
  });

  test("RF-15: si el envío falla se informa y se puede reintentar ya", async () => {
    const { mail, resend } = await setup();
    advance(60_000);
    mail.failing = true;
    const failed = await resend();
    assert.equal(failed.status, 503);
    assert.deepStrictEqual(failed.body, { error: "no se pudo enviar el correo, inténtalo de nuevo" });
    mail.failing = false;
    assert.equal((await resend()).status, 200);
  });

  test("RF-16: con el correo verificado no se envía nada", async () => {
    const { mail, resend, confirm } = await setup();
    await confirm(lastToken(mail, EMAIL, VERIFY));
    advance(60_000);
    const response = await resend();
    assert.equal(response.status, 400);
    assert.deepStrictEqual(response.body, { error: "tu correo ya está verificado" });
    assert.equal(mail.sent.length, 1);
  });

  test("reenviar exige sesión", async () => {
    const { app } = await setup();
    assert.equal((await supertest(app).post("/api/email/verification")).status, 401);
  });

  test("RF-1: si el envío falla, el registro responde 201 igual", async () => {
    const mail = fakeMail();
    mail.failing = true;
    const app = await authApp({ mailIntegration: mail.integration });
    const response = await registerUser(app);
    assert.equal(response.status, 201);
    assert.equal(response.body.emailVerified, false);
  });

  test("RF-13: sin envío configurado no se envía nada y se informa que no está disponible", async () => {
    const app = await authApp();
    assert.equal((await registerUser(app)).status, 201);
    assert.equal(await EmailToken.countDocuments(), 0);
    assert.deepStrictEqual((await supertest(app).get("/api/email")).body, { available: false });
    const session = await loginAs(app, EMAIL, PASSWORD);
    const resend = await session.agent.post("/api/email/verification").set(CSRF_HEADER, session.csrf);
    assert.equal(resend.status, 503);
    assert.equal((await supertest(app).post("/api/email/verification/confirm").send({ token: "x" })).status, 503);
  });

  test("RF-13: con envío configurado dice que está disponible", async () => {
    const { app } = await setup();
    assert.deepStrictEqual((await supertest(app).get("/api/email")).body, { available: true });
  });
});
