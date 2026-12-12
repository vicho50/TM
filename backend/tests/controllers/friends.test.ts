// Spec 026: amistades (RF-1 a RF-7) y visibilidad de estadísticas (RF-8 a RF-12, RNF-1, RNF-3).
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import supertest from "supertest";
import { Friendship } from "../../src/models/friendship.ts";
import { GameAccount } from "../../src/models/gameAccount.ts";
import { User } from "../../src/models/user.ts";
import { connectDatabase } from "../../src/server.ts";
import { testConfig } from "../server/helpers.ts";
import { authApp, closeTestServers, deleteMe, linkAccountFor, signUp, withSession } from "./helpers.ts";
import type { SignedUp } from "./helpers.ts";

const field = (body: unknown, key: string): unknown =>
  typeof body === "object" && body !== null ? Reflect.get(body, key) : undefined;
const list = (body: unknown, key: string): unknown[] => {
  const value = field(body, key);
  assert.ok(Array.isArray(value), `falta la lista ${key}`);
  return value;
};

type App = Awaited<ReturnType<typeof authApp>>;

async function three(app: App): Promise<[SignedUp, SignedUp, SignedUp]> {
  const ana = await signUp(app);
  const beto = await signUp(app, { email: "beto@example.com", username: "Beto" });
  const caro = await signUp(app, { email: "caro@example.com", username: "Caro" });
  return [ana, beto, caro];
}

const get = (session: SignedUp, path: string) => withSession(session.agent.get(path), session.csrf);
const send = (session: SignedUp, userId: unknown) =>
  withSession(session.agent.post("/api/friends/requests"), session.csrf).send({ userId });
const accept = (session: SignedUp, id: string) =>
  withSession(session.agent.post(`/api/friends/requests/${id}/accept`), session.csrf);
const dropRequest = (session: SignedUp, id: string) =>
  withSession(session.agent.delete(`/api/friends/requests/${id}`), session.csrf);
const unfriend = (session: SignedUp, userId: string) =>
  withSession(session.agent.delete(`/api/friends/${userId}`), session.csrf);
const setVisibility = (session: SignedUp, accountId: string, visibility: unknown) =>
  withSession(session.agent.put(`/api/accounts/${accountId}/visibility`), session.csrf).send({ visibility });

const requestId = (body: unknown, key: "incoming" | "outgoing"): string =>
  field(list(body, key)[0], "id") as string;

async function befriend(from: SignedUp, to: SignedUp): Promise<void> {
  const sent = await send(from, to.id);
  await accept(to, requestId(sent.body, "outgoing"));
}

describe("amigos y visibilidad (spec 026)", () => {
  before(async () => {
    await connectDatabase(testConfig().db);
    await User.init();
    await GameAccount.init();
    await Friendship.init();
  });
  beforeEach(async () => {
    await User.deleteMany({});
    await GameAccount.deleteMany({});
    await Friendship.deleteMany({});
  });
  after(async () => {
    await closeTestServers();
    await mongoose.disconnect();
  });

  test("las rutas exigen sesión", async () => {
    const app = await authApp();
    assert.equal((await supertest(app).get("/api/friends")).status, 401);
    assert.equal((await supertest(app).post("/api/friends/requests").send({})).status, 401);
  });

  test("RF-1, RF-2, RF-7: solicitud pendiente, aceptación y cada uno ve solo lo suyo", async () => {
    const app = await authApp();
    const [ana, beto, caro] = await three(app);
    const sent = await send(ana, beto.id);
    assert.equal(sent.status, 201);
    assert.equal(list(sent.body, "outgoing").length, 1);

    const received = await get(beto, "/api/friends");
    assert.equal(list(received.body, "incoming").length, 1);
    assert.ok(!JSON.stringify(received.body).includes("@"), "sin correos (RNF-3)");
    assert.deepStrictEqual((await get(caro, "/api/friends")).body, { friends: [], incoming: [], outgoing: [] });

    const id = requestId(received.body, "incoming");
    assert.equal((await accept(caro, id)).status, 404, "un tercero no puede aceptar");
    assert.equal((await accept(ana, id)).status, 404, "quien la envió no puede aceptar");
    const accepted = await accept(beto, id);
    assert.equal(accepted.status, 200);
    assert.equal(field(list(accepted.body, "friends")[0], "id"), ana.id);
    assert.equal(field(list((await get(ana, "/api/friends")).body, "friends")[0], "id"), beto.id);
  });

  test("RF-3: rechazar o cancelar elimina la solicitud; aceptarla después no crea la amistad", async () => {
    const app = await authApp();
    const [ana, beto, caro] = await three(app);
    const first = requestId((await send(ana, beto.id)).body, "outgoing");
    assert.equal((await dropRequest(caro, first)).status, 404);
    assert.equal((await dropRequest(beto, first)).status, 200);
    assert.equal((await accept(beto, first)).status, 404);
    const second = requestId((await send(ana, beto.id)).body, "outgoing");
    assert.equal((await dropRequest(ana, second)).status, 200);
    assert.equal(await Friendship.countDocuments(), 0);
  });

  test("RF-4: no se crea otra, ni hacia uno mismo ni hacia quien no existe", async () => {
    const app = await authApp();
    const [ana, beto] = await three(app);
    await send(ana, beto.id);
    assert.deepStrictEqual((await send(ana, beto.id)).body, { error: "ya enviaste una solicitud" });
    assert.equal((await send(ana, ana.id.toUpperCase())).status, 400);
    assert.equal((await send(ana, "0123456789abcdef01234567")).status, 404);
    assert.equal((await send(ana, { $ne: null })).status, 400);
    await accept(beto, requestId((await get(beto, "/api/friends")).body, "incoming"));
    assert.deepStrictEqual((await send(beto, ana.id)).body, { error: "ya son amigos" });
  });

  test("RF-5: una solicitud cruzada los hace amigos una sola vez, también a la vez", async () => {
    const app = await authApp();
    const [ana, beto, caro] = await three(app);
    await send(ana, beto.id);
    const back = await send(beto, ana.id);
    assert.equal(back.status, 200);
    assert.equal(list(back.body, "friends").length, 1);

    await Promise.all([send(ana, caro.id), send(caro, ana.id)]);
    assert.equal(await Friendship.countDocuments({ status: "accepted" }), 2);
    assert.equal(await Friendship.countDocuments(), 2);
  });

  test("RF-6: eliminar deshace la relación para ambos", async () => {
    const app = await authApp();
    const [ana, beto] = await three(app);
    await befriend(ana, beto);
    assert.equal((await unfriend(beto, ana.id)).status, 200);
    assert.deepStrictEqual(list((await get(ana, "/api/friends")).body, "friends"), []);
    assert.equal((await unfriend(beto, ana.id)).status, 404);
  });

  test("eliminar la cuenta borra sus amistades y solicitudes", async () => {
    const app = await authApp();
    const [ana, beto, caro] = await three(app);
    await befriend(ana, beto);
    await send(caro, ana.id);
    await deleteMe(ana);
    assert.equal(await Friendship.countDocuments(), 0);
  });

  test("RF-8, RF-9: la visibilidad empieza en «cualquiera» y solo la cambia el dueño", async () => {
    const app = await authApp();
    const [ana, beto] = await three(app);
    const accountId = await linkAccountFor(ana, "lol");
    const before = await get(beto, `/api/accounts/${accountId}`);
    assert.equal(field(before.body, "statsVisibility"), undefined);
    assert.equal(field(before.body, "statsRestricted"), undefined);

    assert.equal((await setVisibility(beto, accountId, "friends")).status, 403);
    assert.equal((await setVisibility(ana, accountId, "nadie")).status, 400);
    const changed = await setVisibility(ana, accountId, "friends");
    assert.equal(changed.status, 200);
    assert.equal(field(changed.body, "statsVisibility"), "friends");
    const back = await setVisibility(ana, accountId, "anyone");
    assert.equal(field(back.body, "statsVisibility"), undefined);
  });

  test("RF-10, RF-11, RNF-1: ninguna respuesta entrega estadísticas restringidas a un no amigo", async () => {
    const app = await authApp();
    const [ana, beto, caro] = await three(app);
    const accountId = await linkAccountFor(ana, "lol");
    await linkAccountFor(beto, "lol");
    await linkAccountFor(caro, "lol");
    await befriend(ana, caro);
    await setVisibility(ana, accountId, "friends");

    const paths = [`/api/users/${ana.id}/games/lol`, `/api/accounts/${accountId}`, `/api/accounts?user=${ana.id}`];
    const stripped = (body: unknown): void => {
      const account = Array.isArray(body) ? body[0] : (field(body, "account") ?? body);
      assert.equal(field(account, "statsRestricted"), true);
      assert.deepStrictEqual(field(account, "rankHistory"), []);
      assert.notEqual(field(account, "currentRank"), undefined);
    };
    for (const path of paths) stripped((await get(beto, path)).body);

    const summary = (await get(beto, paths[0] ?? "")).body;
    assert.deepStrictEqual(field(summary, "recentMatches"), []);
    assert.equal(field(summary, "winRate"), undefined);
    assert.equal(field(summary, "trend"), 0);
    assert.equal(field(summary, "statsRestricted"), true);

    const matches = (await get(beto, "/api/matches?game=lol")).body as unknown[];
    const hers = matches.find((match) => field(field(match, "user"), "id") === ana.id);
    assert.ok(hers, "sigue apareciendo en coincidencias");
    assert.deepStrictEqual(field(field(hers, "account"), "rankHistory"), []);

    // El amigo y la dueña ven todo.
    for (const session of [caro, ana]) {
      const own = (await get(session, paths[0] ?? "")).body;
      assert.notEqual((field(own, "recentMatches") as unknown[]).length, 0);
      assert.notEqual((field(field(own, "account"), "rankHistory") as unknown[]).length, 0);
      assert.equal(field(own, "statsRestricted"), undefined);
    }

    // RF-11: al dejar de ser amigos, la siguiente consulta ya no entrega nada.
    await unfriend(ana, caro.id);
    stripped((await get(caro, paths[0] ?? "")).body);
  });
});
