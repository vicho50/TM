// Enlaces de un solo uso (spec 021, RF-3, RF-5, RF-6, RF-10, RF-12, RNF-2; plan, 2.4). Escribe en la
// base; las reglas de plazos y esperas son puras y viven en `domain/emailToken.ts`.
import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { RESEND_COOLDOWN_MS, isTokenShape, secondsUntilResend, tokenExpiry } from "../domain/emailToken.ts";
import type { EmailPurpose } from "../domain/emailToken.ts";
import { EmailToken } from "../models/emailToken.ts";

export type IssueResult = { ok: true; token: string } | { ok: false; retryAfterSeconds: number };

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isDuplicateKeyError(error: unknown): boolean {
  return error instanceof mongoose.mongo.MongoServerError && error.code === 11000;
}

/**
 * Enlace nuevo, que reemplaza al anterior. Un solo `upsert` condicionado a que el último envío sea
 * de hace 60 s o más: si hay uno reciente, el filtro no coincide y el índice único rechaza la
 * inserción. Así dos peticiones simultáneas emiten uno solo.
 */
export async function issueToken(
  userId: string,
  purpose: EmailPurpose,
  now: Date,
  newEmail?: string,
): Promise<IssueResult> {
  const token = randomBytes(32).toString("base64url");
  try {
    await EmailToken.updateOne(
      { user: userId, purpose, sentAt: { $lte: new Date(now.getTime() - RESEND_COOLDOWN_MS) } },
      {
        $set: {
          tokenHash: hashToken(token),
          sentAt: now,
          expiresAt: tokenExpiry(purpose, now),
          ...(newEmail === undefined ? {} : { newEmail }),
        },
      },
      { upsert: true },
    );
    return { ok: true, token };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const current = await EmailToken.findOne({ user: userId, purpose }, { sentAt: 1 }).lean();
    // Sin documento (se usó entre medio) o con el reloj en el límite: se pide esperar un segundo.
    const retryAfterSeconds = current === null ? 1 : Math.max(1, secondsUntilResend(current.sentAt, now));
    return { ok: false, retryAfterSeconds };
  }
}

/** Usa el enlace: el dueño solo para quien lo borra; `null` si no existe, caducó o ya se usó. */
export async function consumeToken(token: unknown, purpose: EmailPurpose, now: Date): Promise<string | null> {
  if (!isTokenShape(token)) return null;
  const found = await EmailToken.findOneAndDelete({
    tokenHash: hashToken(token),
    purpose,
    expiresAt: { $gt: now },
  }).lean();
  return found === null ? null : found.user.toString();
}

/** Spec 022 (RF-9): como `consumeToken`, con el correo nuevo que se confirma. */
export async function consumeChangeToken(
  token: unknown,
  now: Date,
): Promise<{ userId: string; newEmail: string } | null> {
  if (!isTokenShape(token)) return null;
  const found = await EmailToken.findOneAndDelete({
    tokenHash: hashToken(token),
    purpose: "change",
    expiresAt: { $gt: now },
  }).lean();
  if (found === null || found.newEmail === undefined) return null;
  return { userId: found.user.toString(), newEmail: found.newEmail };
}

export async function deleteToken(userId: string, purpose: EmailPurpose): Promise<void> {
  await EmailToken.deleteOne({ user: userId, purpose });
}

/** RF-15: el correo no salió; se quita ese enlace para poder pedir otro sin esperar. */
export async function releaseToken(userId: string, purpose: EmailPurpose, token: string): Promise<void> {
  await EmailToken.deleteOne({ user: userId, purpose, tokenHash: hashToken(token) });
}

export async function deleteTokens(userId: string): Promise<void> {
  await EmailToken.deleteMany({ user: userId });
}
