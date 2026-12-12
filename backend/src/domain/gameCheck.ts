// Comprobación de las descripciones de juego (spec 025, RF-3): se ejecuta antes de ponerse en
// servicio y dice qué falta o qué es incoherente. Función pura.
import type { GameDefinition } from "./games.ts";

const isRange = (range: { min: number; max: number }, lowest: number): boolean =>
  Number.isInteger(range.min) && Number.isInteger(range.max) && range.min >= lowest && range.max >= range.min;

const unique = (values: readonly string[]): boolean =>
  new Set(values.map((value) => value.toLowerCase())).size === values.length;

export function checkGame(key: string, game: GameDefinition): string[] {
  const problems: string[] = [];
  const need = (ok: boolean, problem: string) => {
    if (!ok) problems.push(`${key}: ${problem}`);
  };
  need(game.id === key, "el id no coincide con su clave");
  for (const field of ["name", "shortName", "handleLabel", "handlePlaceholder", "pointsLabel", "handleError"] as const) {
    need(typeof game[field] === "string" && game[field].trim() !== "", `falta ${field}`);
  }
  need(game.regions.length > 0 && unique(game.regions), "regions debe tener valores distintos");
  need(game.tiers.length > 0 && unique(game.tiers), "tiers debe tener valores distintos");
  const { tiersWithDivisions, distance } = game.scale;
  const withDivisions = Number.isInteger(tiersWithDivisions) && tiersWithDivisions >= 0 && tiersWithDivisions <= game.tiers.length;
  need(withDivisions, "tiersWithDivisions debe estar entre 0 y la cantidad de tiers");
  need((tiersWithDivisions > 0) === (game.divisions.length > 0), "divisions y tiersWithDivisions no concuerdan");
  need(distance !== "points" || tiersWithDivisions > 0, "medir en puntos exige divisiones");
  if (withDivisions && game.tiers.length > 0) {
    const steps = tiersWithDivisions * game.divisions.length + (game.tiers.length - tiersWithDivisions);
    for (let step = 0; step < steps; step += 1) {
      if (!isRange(game.scale.pointsBand(step, steps), 0)) {
        need(false, `pointsBand no da un rango válido en el escalón ${step}`);
        break;
      }
    }
  }
  need(isRange(game.simulation.durationMinutes, 1), "simulation.durationMinutes no es un rango válido");
  need(isRange(game.simulation.pointsPerMatch, 1), "simulation.pointsPerMatch no es un rango válido");
  return problems;
}

export function checkGames(games: Readonly<Record<string, GameDefinition>>): string[] {
  return Object.entries(games).flatMap(([key, game]) => checkGame(key, game));
}
