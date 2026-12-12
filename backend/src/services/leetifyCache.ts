// Caché temporal de las partidas de Leetify (spec 023, RF-7 a RF-11). Solo en memoria: nada se guarda
// en disco ni en la base (spec 019, D1). Las pautas de Leetify permiten una caché temporal de hasta
// 8 horas y prohíben conservar historiales; aquí dura 15 minutos.
import type { LeetifyMatchesReading } from "../domain/leetify.ts";
import type { LeetifyClient } from "./leetifyClient.ts";

export const LEETIFY_CACHE_TTL_MS = 15 * 60 * 1000;
export const LEETIFY_CACHE_MAX_ENTRIES = 500;

export interface LeetifyCacheOptions {
  /** Reloj en milisegundos; por defecto el real. */
  now?: () => number;
  ttlMs?: number;
  maxEntries?: number;
}

export function createCachedLeetifyClient(
  client: LeetifyClient,
  { now = Date.now, ttlMs = LEETIFY_CACHE_TTL_MS, maxEntries = LEETIFY_CACHE_MAX_ENTRIES }: LeetifyCacheOptions = {},
): LeetifyClient {
  const entries = new Map<string, { expiresAt: number; reading: LeetifyMatchesReading }>();
  const readRecentMatches = client.readRecentMatches?.bind(client);

  return {
    // Verificar y resincronizar son peticiones expresas del dueño: siempre consultan (RF-10).
    readPremier(steamId, signal) {
      entries.delete(steamId);
      return client.readPremier(steamId, signal);
    },
    ...(readRecentMatches === undefined
      ? {}
      : {
          async readRecentMatches(steamId: string, signal: AbortSignal): Promise<LeetifyMatchesReading> {
            const cached = entries.get(steamId);
            if (cached !== undefined && cached.expiresAt > now()) return cached.reading;
            entries.delete(steamId);
            const reading = await readRecentMatches(steamId, signal);
            if (reading.kind !== "matches") return reading; // RF-9: los fallos no se guardan
            // `Map` conserva el orden de inserción: la primera clave es la más antigua.
            const oldest = entries.keys().next().value;
            if (entries.size >= maxEntries && oldest !== undefined) entries.delete(oldest);
            entries.set(steamId, { expiresAt: now() + ttlMs, reading });
            return reading;
          },
        }),
  };
}
