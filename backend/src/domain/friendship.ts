// Amistad y visibilidad de estadísticas (spec 026, RF-4, RF-8 a RF-10). Reglas puras.

export const STATS_VISIBILITIES = ["anyone", "friends"] as const;

export type StatsVisibility = (typeof STATS_VISIBILITIES)[number];

export function isStatsVisibility(value: unknown): value is StatsVisibility {
  return STATS_VISIBILITIES.some((visibility) => visibility === value);
}

/** Clave de la relación entre dos usuarios, igual en los dos sentidos: hay como mucho una. */
export function pairKey(a: string, b: string): string {
  return [a.toLowerCase(), b.toLowerCase()].sort().join(":");
}

export interface StatsAccess {
  viewerId: string;
  ownerId: string;
  /** Ausente = «cualquiera» (cuentas anteriores a la spec, RF-9). */
  visibility: StatsVisibility | undefined;
  friends: boolean;
}

export function canSeeStats({ viewerId, ownerId, visibility, friends }: StatsAccess): boolean {
  return viewerId.toLowerCase() === ownerId.toLowerCase() || visibility !== "friends" || friends;
}

interface AccountStats {
  rankHistory: readonly unknown[];
  profile?: { hoursTotal?: number; hoursRecent?: number } | undefined;
}

function withoutHours<P extends { hoursTotal?: number; hoursRecent?: number }>(profile: P) {
  const copy = { ...profile };
  delete copy.hoursTotal;
  delete copy.hoursRecent;
  return copy;
}

/**
 * La cuenta sin sus estadísticas (RF-10, RNF-1): sin historial de rango ni horas de juego. El rango
 * vigente se mantiene, porque las coincidencias se basan en él.
 */
export function restrictAccount<T extends AccountStats>(account: T) {
  return {
    ...account,
    rankHistory: [],
    ...(account.profile === undefined ? {} : { profile: withoutHours(account.profile) }),
    statsRestricted: true as const,
  };
}
