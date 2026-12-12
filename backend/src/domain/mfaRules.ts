// Reglas del segundo factor (spec 022, RF-4). Puras: el instante llega como parámetro.

export const MFA_MAX_FAILURES = 5;
export const MFA_LOCK_MS = 15 * 60_000;
export const BACKUP_CODE_COUNT = 10;

export function lockUntil(now: Date): Date {
  return new Date(now.getTime() + MFA_LOCK_MS);
}

export function isLocked(lockedUntil: Date | null | undefined, now: Date): boolean {
  return lockedUntil != null && now.getTime() < lockedUntil.getTime();
}

/** Código tal como se compara: sin espacios ni guiones y en mayúsculas. Lo que no es texto, vacío. */
export function normalizeCode(raw: unknown): string {
  return typeof raw === "string" ? raw.replace(/[\s-]/g, "").toUpperCase() : "";
}
