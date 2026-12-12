// Spec 023: caché temporal de las partidas de Leetify (RF-7 a RF-11).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import type { LeetifyMatchesReading } from "../../src/domain/leetify.ts";
import { createCachedLeetifyClient } from "../../src/services/leetifyCache.ts";

const MINUTE = 60_000;
const signal = new AbortController().signal;

function source(kind: LeetifyMatchesReading["kind"] = "matches") {
  const calls: string[] = [];
  const state = { kind };
  return {
    calls,
    state,
    client: {
      readPremier: async (): Promise<{ kind: "unrated" }> => ({ kind: "unrated" }),
      readRecentMatches: async (steamId: string): Promise<LeetifyMatchesReading> => {
        calls.push(steamId);
        return state.kind === "matches" ? { kind: "matches", matches: [] } : { kind: "failed" };
      },
    },
  };
}

describe("caché de Leetify (spec 023)", () => {
  test("RF-7, RF-8: repite la lectura durante 15 minutos y después vuelve a consultar", async () => {
    const { client, calls } = source();
    let time = 0;
    const cached = createCachedLeetifyClient(client, { now: () => time });
    await cached.readRecentMatches?.("a", signal);
    time = 15 * MINUTE - 1;
    assert.deepStrictEqual(await cached.readRecentMatches?.("a", signal), { kind: "matches", matches: [] });
    assert.equal(calls.length, 1);
    time = 15 * MINUTE;
    await cached.readRecentMatches?.("a", signal);
    assert.equal(calls.length, 2);
  });

  test("RF-9: un fallo no se guarda", async () => {
    const { client, calls, state } = source("failed");
    const cached = createCachedLeetifyClient(client);
    assert.deepStrictEqual(await cached.readRecentMatches?.("a", signal), { kind: "failed" });
    state.kind = "matches";
    assert.equal((await cached.readRecentMatches?.("a", signal))?.kind, "matches");
    assert.equal(calls.length, 2);
  });

  test("RF-10: resincronizar descarta la lectura guardada de ese jugador", async () => {
    const { client, calls } = source();
    const cached = createCachedLeetifyClient(client);
    await cached.readRecentMatches?.("a", signal);
    await cached.readRecentMatches?.("b", signal);
    await cached.readPremier("a", signal);
    await cached.readRecentMatches?.("a", signal);
    await cached.readRecentMatches?.("b", signal);
    assert.deepStrictEqual(calls, ["a", "b", "a"]);
  });

  test("RF-11: con el cupo lleno sale la entrada más antigua", async () => {
    const { client, calls } = source();
    const cached = createCachedLeetifyClient(client, { maxEntries: 2 });
    for (const id of ["a", "b", "c", "b", "a"]) await cached.readRecentMatches?.(id, signal);
    assert.deepStrictEqual(calls, ["a", "b", "c", "a"]);
  });

  test("sin lectura de partidas en el cliente, la caché tampoco la ofrece", () => {
    const cached = createCachedLeetifyClient({ readPremier: async () => ({ kind: "failed" }) });
    assert.equal(cached.readRecentMatches, undefined);
  });
});
