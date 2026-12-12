// Comprobación del segundo factor (spec 022, RF-3 a RF-6). Cada intento se apunta antes de
// comprobarlo, así las peticiones simultáneas no pasan del límite, y los códigos se gastan con una
// escritura condicionada: dos usos a la vez del mismo entran una sola vez.
import { backupCodeUsedMail } from "../domain/mailMessages.ts";
import { MFA_MAX_FAILURES, lockUntil, normalizeCode } from "../domain/mfaRules.ts";
import { verifyTotp } from "../domain/totp.ts";
import { User } from "../models/user.ts";
import { logger } from "../utils/logger.ts";
import { sendInBackground } from "./mailer.ts";
import type { Mailer } from "./mailer.ts";
import { hashBackupCode, openSecret } from "./mfaSecrets.ts";

export const MFA_MESSAGES = {
  wrongCode: "el código no es válido",
  locked: "demasiados códigos erróneos, inténtalo de nuevo en 15 minutos",
  wrongPassword: "la contraseña no es correcta",
} as const;

export type FactorResult = "ok" | "wrong" | "locked";

/** Estado y mensaje de un intento que no pasó. */
export function factorFailure(result: "wrong" | "locked"): { status: number; error: string } {
  return result === "locked"
    ? { status: 429, error: MFA_MESSAGES.locked }
    : { status: 400, error: MFA_MESSAGES.wrongCode };
}

/** Cada contador con su bloqueo: el del segundo paso y el de la recuperación sin correo. */
export type AttemptKind = "mfa" | "recovery";

const FIELDS = {
  mfa: { count: "mfaFailures", lock: "mfaLockedUntil" },
  recovery: { count: "recoveryFailures", lock: "recoveryLockedUntil" },
} as const;

async function lock(userId: string, kind: AttemptKind, now: Date): Promise<void> {
  const fields = FIELDS[kind];
  await User.updateOne({ _id: userId }, { $set: { [fields.lock]: lockUntil(now), [fields.count]: 0 } });
}

/** Número de este intento, o `null` si la cuenta está bloqueada. */
export async function reserveAttempt(userId: string, kind: AttemptKind, now: Date): Promise<number | null> {
  const fields = FIELDS[kind];
  const user = await User.findOneAndUpdate(
    { _id: userId, $or: [{ [fields.lock]: null }, { [fields.lock]: { $lte: now } }] },
    { $inc: { [fields.count]: 1 } },
    { returnDocument: "after", projection: { [fields.count]: 1 } },
  ).lean();
  if (user === null) return null;
  const attempt = user[fields.count] ?? 1;
  if (attempt <= MFA_MAX_FAILURES) return attempt;
  await lock(userId, kind, now);
  return null;
}

/** Tras un fallo: `true` si con este intento la cuenta quedó bloqueada. */
export async function failAttempt(userId: string, kind: AttemptKind, attempt: number, now: Date): Promise<boolean> {
  if (attempt < MFA_MAX_FAILURES) return false;
  await lock(userId, kind, now);
  return true;
}

export async function clearAttempts(userId: string, kind: AttemptKind): Promise<void> {
  const fields = FIELDS[kind];
  await User.updateOne({ _id: userId }, { $set: { [fields.count]: 0, [fields.lock]: null } });
}

export interface FactorInput {
  userId: string;
  code: unknown;
  jwtSecret: string;
  now: Date;
  /** Para avisar del uso de un código de respaldo (RF-5); sin él no se avisa. */
  mailer: Mailer | undefined;
}

async function useTotp(userId: string, code: string, jwtSecret: string, now: Date): Promise<boolean> {
  const user = await User.findById(userId, { mfaSecret: 1, mfaLastStep: 1 }).lean();
  const secret = openSecret(user?.mfaSecret ?? "", jwtSecret);
  const step = secret === null ? null : verifyTotp(secret, code, now, user?.mfaLastStep ?? null);
  if (step === null) return false;
  const used = await User.updateOne(
    { _id: userId, $or: [{ mfaLastStep: null }, { mfaLastStep: { $lt: step } }] },
    { $set: { mfaLastStep: step } },
  );
  return used.modifiedCount === 1;
}

async function useBackupCode(userId: string, code: string, mailer: Mailer | undefined): Promise<boolean> {
  const hash = hashBackupCode(code);
  const user = await User.findOneAndUpdate(
    { _id: userId, mfaBackupCodes: hash },
    { $pull: { mfaBackupCodes: hash } },
    { returnDocument: "after", projection: { email: 1, mfaBackupCodes: 1 } },
  ).lean();
  if (user === null) return false;
  if (mailer !== undefined) {
    const content = backupCodeUsedMail(user.mfaBackupCodes?.length ?? 0);
    sendInBackground(mailer, { to: user.email, ...content }, logger);
  }
  return true;
}

/** Código de la aplicación (6 dígitos) o de respaldo. Sin código no se gasta un intento. */
export async function checkSecondFactor({ userId, code, jwtSecret, now, mailer }: FactorInput): Promise<FactorResult> {
  const normalized = normalizeCode(code);
  if (normalized === "") return "wrong";
  const attempt = await reserveAttempt(userId, "mfa", now);
  if (attempt === null) return "locked";
  const ok = /^\d{6}$/.test(normalized)
    ? await useTotp(userId, normalized, jwtSecret, now)
    : await useBackupCode(userId, normalized, mailer);
  if (!ok) return (await failAttempt(userId, "mfa", attempt, now)) ? "locked" : "wrong";
  await clearAttempts(userId, "mfa");
  return "ok";
}
