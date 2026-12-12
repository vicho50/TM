import { GAMES, type Dice } from '@/domain/games';
import { ladder, normalizeStep, pointsBand } from '@/domain/rankScale';
import type { GameId } from '@/domain/types';

/**
 * Proveedor de rango simulado del modo simulado (spec 007, RF-21, RNF-6; plan 3.9).
 *
 * Mismo contrato que `backend/src/services/rankProvider.ts` (`simulateReading` de
 * `backend/src/domain/rankSimulator.ts`, spec 004 plan sección 4): mismos nombres de tipos,
 * mismas entradas y mismas salidas, con el algoritmo copiado para que, dados el juego, el
 * identificador y el número de lectura, den la misma lectura que el servidor. Si divergen,
 * manda el servidor. Es una función pura: sin reloj, sin azar propio y sin red; el instante
 * llega como parámetro y solo fija las fechas.
 */

export interface SimulatedMatch {
  id: string;
  gameId: GameId;
  playedAt: Date;
  result: 'win' | 'loss';
  summary: string;
  durationMinutes: number;
  rankDelta: number;
}

export interface Snapshot {
  tier: string;
  division?: string;
  points: number;
  normalized: number;
  recordedAt: Date;
}

export interface SimulatedReading {
  snapshot: Snapshot;
  matches: SimulatedMatch[];
  mainMatchId: string;
}

export interface ReadingInput {
  gameId: GameId;
  canonicalHandle: string;
  readingNumber: number;
  now: Date;
}

/** FNV-1a de 32 bits sobre unidades UTF-16. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Generador mulberry32: valores en [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick<T>(rng: () => number, list: readonly T[]): T {
  const value = list[randInt(rng, 0, list.length - 1)];
  if (value === undefined) throw new RangeError('lista vacía');
  return value;
}

/** Identificador canónico: sin espacios en los extremos y en minúsculas. */
export function canonicalHandle(handle: string): string {
  return handle.trim().toLowerCase();
}

/** Generador de la lectura k: semilla `juego|identificador|lectura`. */
function readingRng(gameId: GameId, canonical: string, k: number): () => number {
  return createRng(hash32(`${gameId}|${canonical}|${k}`));
}

export function evolveStep(previous: number, delta: -1 | 0 | 1, size: number): number {
  return Math.min(size - 1, Math.max(0, previous + delta));
}

function toDelta(value: number): -1 | 0 | 1 {
  return value < 0 ? -1 : value > 0 ? 1 : 0;
}

/** Escalón de la lectura n: uniforme en la lectura 0 y -1, 0 o +1 en cada siguiente. */
export function stepAt(gameId: GameId, canonical: string, readingNumber: number): number {
  const size = ladder(gameId).length;
  let step = randInt(readingRng(gameId, canonical, 0), 0, size - 1);
  for (let k = 1; k <= readingNumber; k += 1) {
    const delta = toDelta(randInt(readingRng(gameId, canonical, k), -1, 1));
    step = evolveStep(step, delta, size);
  }
  return step;
}

/**
 * Lectura completa de una cuenta. El orden de consumo del generador es contrato:
 * (descartado), puntos, número de partidas y, por partida, [edad si j > 0], resultado,
 * duración, magnitud y campos del resumen.
 */
export function readAccountState(input: ReadingInput): SimulatedReading {
  const { gameId, canonicalHandle: canonical, readingNumber: n, now } = input;
  const rng = readingRng(gameId, canonical, n);
  rng(); // el primer valor ya lo usa stepAt

  const step = stepAt(gameId, canonical, n);
  const ladderStep = ladder(gameId)[step];
  if (ladderStep === undefined) throw new RangeError(`escalón fuera de la escala de ${gameId}: ${step}`);
  const range = pointsBand(gameId, step);
  const points = randInt(rng, range.min, range.max);
  const snapshot: Snapshot = {
    tier: ladderStep.tier,
    ...(ladderStep.division === undefined ? {} : { division: ladderStep.division }),
    points,
    normalized: normalizeStep(gameId, step),
    recordedAt: new Date(now.getTime()),
  };

  const count = randInt(rng, 1, 8);
  const { simulation } = GAMES[gameId];
  const dice: Dice = { int: (min, max) => randInt(rng, min, max), pick: (items) => pick(rng, items) };
  const matches: SimulatedMatch[] = [];
  let ageMinutes = 0;
  for (let j = 0; j < count; j += 1) {
    if (j > 0) ageMinutes += randInt(rng, 20, 180);
    const result = rng() < 0.5 ? 'win' : 'loss';
    const durationMinutes = randInt(rng, simulation.durationMinutes.min, simulation.durationMinutes.max);
    const magnitude = randInt(rng, simulation.pointsPerMatch.min, simulation.pointsPerMatch.max);
    const summary = simulation.summary(dice, result);
    matches.push({
      id: `m-${n}-${j}`,
      gameId,
      playedAt: new Date(now.getTime() - ageMinutes * 60_000),
      result,
      summary,
      durationMinutes,
      rankDelta: result === 'win' ? magnitude : -magnitude,
    });
  }

  return { snapshot, matches, mainMatchId: `m-${n}-0` };
}
