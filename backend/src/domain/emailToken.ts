// Enlaces de un solo uso enviados por correo (spec 021, RF-3, RF-6, RF-12, RNF-1). Funciones puras:
// el instante llega como parámetro; sin Express, Mongoose ni reloj.

export type EmailPurpose = "verify" | "reset" | "change";

export const EMAIL_PURPOSES: readonly EmailPurpose[] = ["verify", "reset", "change"];

/** RNF-1: 24 h la verificación; 30 min la recuperación de contraseña y el cambio de correo (spec 022). */
export const TOKEN_TTL_MS: Readonly<Record<EmailPurpose, number>> = {
  verify: 24 * 60 * 60 * 1000,
  reset: 30 * 60 * 1000,
  change: 30 * 60 * 1000,
};

/** RF-6, RF-12: tiempo mínimo entre dos envíos del mismo tipo a la misma cuenta. */
export const RESEND_COOLDOWN_MS = 60_000;

// 32 bytes en base64url: lo que genera el servicio. Cualquier otra cosa se descarta sin consultar.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function tokenExpiry(purpose: EmailPurpose, now: Date): Date {
  return new Date(now.getTime() + TOKEN_TTL_MS[purpose]);
}

/** Caduca justo en `expiresAt` (no antes). */
export function isExpired(expiresAt: Date, now: Date): boolean {
  return now.getTime() >= expiresAt.getTime();
}

/** Segundos que faltan para poder pedir otro envío; 0 si ya se puede. */
export function secondsUntilResend(sentAt: Date, now: Date): number {
  const remaining = sentAt.getTime() + RESEND_COOLDOWN_MS - now.getTime();
  return remaining <= 0 ? 0 : Math.ceil(remaining / 1000);
}

export function isTokenShape(value: unknown): value is string {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}
