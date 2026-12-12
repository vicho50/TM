// Escala de rango, normalización y bandas de puntos (spec 004, RF-36, DP-2, DP-26, DP-34;
// spec 007, RNF-6). Copia del criterio de `backend/src/domain/rankScale.ts` con los mismos
// nombres y firmas; si divergen, manda la del servidor. Funciones puras: sin reloj ni red.
import { GAMES } from './games';
import type { GameId } from './types';

/** Un escalón: cada división de un tier con divisiones, o el tier entero si no las tiene. */
export interface RankStep {
  tier: string;
  division?: string;
}

function buildLadder(gameId: GameId): readonly RankStep[] {
  const { tiers, divisions } = GAMES[gameId];
  const steps: RankStep[] = [];
  tiers.forEach((tier, tierIndex) => {
    if (tierIndex < GAMES[gameId].scale.tiersWithDivisions) {
      for (const division of divisions) steps.push({ tier, division });
    } else {
      steps.push({ tier });
    }
  });
  return steps;
}

const LADDERS = new Map<GameId, readonly RankStep[]>();

/** Escalones de menor a mayor: LoL 31, CS2 7, R6 36. */
export function ladder(gameId: GameId): readonly RankStep[] {
  let steps = LADDERS.get(gameId);
  if (steps === undefined) {
    steps = buildLadder(gameId);
    LADDERS.set(gameId, steps);
  }
  return steps;
}

/**
 * Posición del escalón. `null` si el tier no está en la escala. En un tier con divisiones,
 * una división ausente o desconocida cuenta como la más baja; en un tier sin divisiones, la
 * división se ignora (DP-26).
 */
export function stepIndexOf(gameId: GameId, tier: string, division?: string): number | null {
  const first = ladder(gameId).findIndex((step) => step.tier === tier);
  if (first < 0) return null;
  const firstStep = ladder(gameId)[first];
  if (firstStep?.division === undefined) return first;
  const offset = division === undefined ? -1 : GAMES[gameId].divisions.indexOf(division);
  return first + Math.max(0, offset);
}

function assertStep(gameId: GameId, stepIndex: number): void {
  const size = ladder(gameId).length;
  if (!Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex >= size) {
    throw new RangeError(`escalón fuera de la escala de ${gameId}: ${stepIndex}`);
  }
}

/** `round(paso * 100 / (tamaño − 1))`; el producto va antes de la división. */
export function normalizeStep(gameId: GameId, stepIndex: number): number {
  assertStep(gameId, stepIndex);
  return Math.round((stepIndex * 100) / (ladder(gameId).length - 1));
}

/** Valor normalizado 0–100 de un tier y división; tier inexistente = 0. */
export function normalizeRank(gameId: GameId, tier: string, division?: string): number {
  const stepIndex = stepIndexOf(gameId, tier, division);
  return stepIndex === null ? 0 : normalizeStep(gameId, stepIndex);
}

/**
 * Banda cerrada de puntos del escalón (DP-34): LoL 0–99 con división y 0–999 en Master+;
 * CS2 de 5000 en 5000 y Gold 30000–34999; R6 de 100 en 100 desde 1000 y Champion 4500–4999.
 */
export function pointsBand(gameId: GameId, stepIndex: number): { min: number; max: number } {
  assertStep(gameId, stepIndex);
  return GAMES[gameId].scale.pointsBand(stepIndex, ladder(gameId).length);
}

/* Posición en puntos (spec 024): cada división vale 100 y el tramo superior, sin tope. */

const DIVISION_POINTS = 100;

/** Primer escalón sin divisiones; sin ninguno, el total de escalones. */
function topStep(gameId: GameId): number {
  const index = ladder(gameId).findIndex((step) => step.division === undefined);
  return index < 0 ? ladder(gameId).length : index;
}

/** `true` si el rango está en el tramo superior, sin divisiones. */
export function isTopTier(gameId: GameId, rank: { tier?: string }): boolean {
  return rank.tier !== undefined && (stepIndexOf(gameId, rank.tier) ?? 0) >= topStep(gameId);
}

/** Puntos acumulados desde el primer escalón; un tier desconocido cuenta como el más bajo. */
export function rankPosition(gameId: GameId, rank: { tier?: string; division?: string; points?: number }): number {
  const step = rank.tier === undefined ? 0 : (stepIndexOf(gameId, rank.tier, rank.division) ?? 0);
  return Math.min(step, topStep(gameId)) * DIVISION_POINTS + Math.max(0, rank.points ?? 0);
}
