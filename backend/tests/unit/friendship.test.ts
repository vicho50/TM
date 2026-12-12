// Spec 026: reglas puras de amistad y visibilidad (RF-4, RF-8 a RF-10).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { parseRiotMatch } from "../../src/domain/riotData.ts";
import { canSeeStats, isStatsVisibility, pairKey, restrictAccount } from "../../src/domain/friendship.ts";

describe("amistad y visibilidad", () => {
  test("la clave del par no depende del orden ni de las mayúsculas", () => {
    assert.equal(pairKey("B1", "a2"), pairKey("a2", "b1"));
    assert.notEqual(pairKey("a2", "b1"), pairKey("a2", "b3"));
  });

  test("RF-10: en «solo amigos» ven el dueño y sus amigos", () => {
    const base = { viewerId: "a", ownerId: "b", friends: false } as const;
    assert.equal(canSeeStats({ ...base, visibility: undefined }), true);
    assert.equal(canSeeStats({ ...base, visibility: "anyone" }), true);
    assert.equal(canSeeStats({ ...base, visibility: "friends" }), false);
    assert.equal(canSeeStats({ ...base, visibility: "friends", friends: true }), true);
    assert.equal(canSeeStats({ ...base, visibility: "friends", ownerId: "A" }), true);
  });

  test("solo dos valores de visibilidad", () => {
    assert.equal(isStatsVisibility("anyone"), true);
    assert.equal(isStatsVisibility("friends"), true);
    for (const value of ["", "todos", null, undefined, ["friends"]]) assert.equal(isStatsVisibility(value), false);
  });

  test("la cuenta restringida pierde historial y horas, no el rango vigente", () => {
    const account = {
      handle: "x",
      currentRank: { tier: "Gold" },
      rankHistory: [{ tier: "Silver" }],
      profile: { level: 3, hoursTotal: 10, hoursRecent: 1 },
    };
    assert.deepStrictEqual(restrictAccount(account), {
      handle: "x",
      currentRank: { tier: "Gold" },
      rankHistory: [],
      profile: { level: 3 },
      statsRestricted: true,
    });
    assert.equal(account.rankHistory.length, 1, "no muta la original");
  });

  test("RF-13: una partida personalizada se descarta", () => {
    for (const info of [{ queueId: 0 }, { queueId: 420, gameType: "CUSTOM_GAME" }]) {
      assert.deepStrictEqual(parseRiotMatch({ metadata: { matchId: "LA2_1" }, info }, "puuid"), { kind: "remake" });
    }
  });
});
