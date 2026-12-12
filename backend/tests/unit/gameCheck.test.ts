// Spec 025: descripciones de juego (RF-3, RF-4) y copia del frontend (RNF-2).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { checkGame, checkGames } from "../../src/domain/gameCheck.ts";
import { GAMES } from "../../src/domain/games.ts";

describe("descripciones de juego (spec 025)", () => {
  test("las del catálogo son válidas", () => {
    assert.deepStrictEqual(checkGames(GAMES), []);
  });

  test("dice qué falta o qué no concuerda", () => {
    const broken = { ...GAMES.lol, name: "", regions: [], divisions: [] };
    assert.deepStrictEqual(checkGame("lol", broken), [
      "lol: falta name",
      "lol: regions debe tener valores distintos",
      "lol: divisions y tiersWithDivisions no concuerdan",
    ]);
  });

  test("la copia del frontend describe los mismos juegos", async () => {
    // Importación calculada: así `tsc` no revisa el frontend con la configuración del backend.
    const url = new URL("../../../frontend/src/domain/games.ts", import.meta.url).href;
    const module: unknown = await import(url);
    const other = Reflect.get(Object(module), "GAMES") as typeof GAMES;
    assert.deepStrictEqual(Object.keys(other), Object.keys(GAMES));
    for (const [id, game] of Object.entries(GAMES)) {
      const copy = other[id as keyof typeof GAMES];
      for (const field of ["name", "regions", "tiers", "divisions", "handleError", "offers", "pointsLabel"] as const) {
        assert.deepStrictEqual(copy[field], game[field], `${id}.${field}`);
      }
      assert.equal(copy.handlePattern.source, game.handlePattern.source);
      assert.equal(copy.scale.tiersWithDivisions, game.scale.tiersWithDivisions);
      assert.equal(copy.scale.distance, game.scale.distance);
      assert.deepStrictEqual(copy.simulation.durationMinutes, game.simulation.durationMinutes);
      assert.deepStrictEqual(copy.simulation.pointsPerMatch, game.simulation.pointsPerMatch);
    }
  });
});
