// Segundo factor (spec 022, RF-1, RF-2, RF-6, RF-14, RF-15): `/api/mfa`. Todo con sesión.
import { Router } from "express";
import type { Request, Response } from "express";
import { normalizeCode } from "../domain/mfaRules.ts";
import { otpauthUri, verifyTotp } from "../domain/totp.ts";
import { User } from "../models/user.ts";
import type { UserDocument } from "../models/user.ts";
import { readField } from "../services/credentials.ts";
import type { Mailer } from "../services/mailer.ts";
import { MFA_MESSAGES, checkSecondFactor, factorFailure } from "../services/mfa.ts";
import { createBackupCodes, createTotpSecret, openSecret, sealSecret } from "../services/mfaSecrets.ts";
import { verifyPassword } from "../services/passwords.ts";
import { issueSession } from "../services/sessionIssue.ts";
import { CSRF_HEADER, SESSION_MESSAGES } from "../services/sessionToken.ts";
import { clock } from "../utils/clock.ts";
import type { NodeEnv } from "../utils/config.ts";
import { createWithUser } from "../utils/middleware.ts";

export const MFA_SETUP_MESSAGES = {
  unverified: "confirma tu correo antes de activar el segundo factor",
  alreadyEnabled: "el segundo factor ya está activo",
  notEnabled: "el segundo factor no está activo",
  restart: "vuelve a empezar la activación",
  disabled: "el segundo factor quedó desactivado",
} as const;

export interface MfaRouterOptions {
  jwtSecret: string;
  nodeEnv: NodeEnv;
  now: () => number; // segundos Unix
  mailer?: Mailer | undefined;
}

export function createMfaRouter({ jwtSecret, nodeEnv, now, mailer }: MfaRouterOptions): Router {
  const router = Router();
  router.use(createWithUser({ jwtSecret, now }));

  /** El usuario de la sesión; si ya no existe, responde 401. */
  async function sessionUser(request: Request, response: Response): Promise<UserDocument | null> {
    const user = await User.findById(request.userId);
    if (user === null) response.status(401).json({ error: SESSION_MESSAGES.invalidToken });
    return user;
  }

  async function passwordMatches(user: UserDocument, body: unknown): Promise<boolean> {
    const password = readField(body, "password");
    return typeof password === "string" && (await verifyPassword(password, user.passwordHash));
  }

  /** RF-6: factor activo, contraseña correcta y código válido; si no, responde y devuelve `null`. */
  async function confirmIdentity(request: Request, response: Response): Promise<UserDocument | null> {
    const user = await sessionUser(request, response);
    if (user === null) return null;
    if (user.mfaEnabled !== true) {
      response.status(400).json({ error: MFA_SETUP_MESSAGES.notEnabled });
      return null;
    }
    if (!(await passwordMatches(user, request.body))) {
      response.status(400).json({ error: MFA_MESSAGES.wrongPassword });
      return null;
    }
    const code = readField(request.body, "code");
    const result = await checkSecondFactor({ userId: user.id, code, jwtSecret, now: clock.now(), mailer });
    if (result === "ok") return user;
    const failure = factorFailure(result);
    response.status(failure.status).json({ error: failure.error });
    return null;
  }

  router.get("/", async (request, response) => {
    const user = await sessionUser(request, response);
    if (user === null) return;
    const enabled = user.mfaEnabled === true;
    response.status(200).json({
      enabled,
      backupCodesLeft: enabled ? (user.mfaBackupCodes?.length ?? 0) : 0,
      emailVerified: user.emailVerifiedAt != null,
    });
  });

  router.post("/setup", async (request, response) => {
    const user = await sessionUser(request, response);
    if (user === null) return;
    if (user.emailVerifiedAt == null) {
      response.status(400).json({ error: MFA_SETUP_MESSAGES.unverified }); // RF-1
      return;
    }
    if (user.mfaEnabled === true) {
      response.status(400).json({ error: MFA_SETUP_MESSAGES.alreadyEnabled });
      return;
    }
    if (!(await passwordMatches(user, request.body))) {
      response.status(400).json({ error: MFA_MESSAGES.wrongPassword }); // RF-14
      return;
    }
    const secret = createTotpSecret();
    await User.updateOne({ _id: user._id }, { $set: { mfaPendingSecret: sealSecret(secret, jwtSecret) } });
    response.status(200).json({ secret, uri: otpauthUri(secret, user.email) });
  });

  router.post("/enable", async (request, response) => {
    const user = await sessionUser(request, response);
    if (user === null) return;
    if (user.mfaEnabled === true) {
      response.status(400).json({ error: MFA_SETUP_MESSAGES.alreadyEnabled });
      return;
    }
    const sealed = user.mfaPendingSecret ?? null;
    const secret = sealed === null ? null : openSecret(sealed, jwtSecret);
    if (secret === null) {
      response.status(400).json({ error: MFA_SETUP_MESSAGES.restart });
      return;
    }
    const step = verifyTotp(secret, normalizeCode(readField(request.body, "code")), clock.now(), null);
    if (step === null) {
      response.status(400).json({ error: MFA_MESSAGES.wrongCode });
      return;
    }
    const { codes, hashes } = createBackupCodes();
    // Condicionada al mismo secreto pendiente: dos activaciones a la vez dejan una sola lista de códigos.
    const updated = await User.findOneAndUpdate(
      { _id: user._id, mfaEnabled: { $ne: true }, mfaPendingSecret: sealed },
      {
        $set: {
          mfaEnabled: true,
          mfaSecret: sealed,
          mfaPendingSecret: null,
          mfaBackupCodes: hashes,
          mfaLastStep: step,
          mfaFailures: 0,
          mfaLockedUntil: null,
        },
        $inc: { sessionVersion: 1 },
      },
      { returnDocument: "after" },
    );
    if (updated === null) {
      response.status(400).json({ error: MFA_SETUP_MESSAGES.restart });
      return;
    }
    // RF-15: las demás sesiones caen; esta sigue, con el mismo comprobante.
    issueSession(response, updated, { jwtSecret, nodeEnv, nowSeconds: now(), csrf: request.get(CSRF_HEADER) });
    response.status(200).json({ backupCodes: codes });
  });

  router.post("/disable", async (request, response) => {
    const user = await confirmIdentity(request, response);
    if (user === null) return;
    await User.updateOne(
      { _id: user._id },
      { $set: { mfaEnabled: false, mfaSecret: null, mfaPendingSecret: null, mfaBackupCodes: [], mfaLastStep: null } },
    );
    response.status(200).json({ message: MFA_SETUP_MESSAGES.disabled });
  });

  router.post("/backup-codes", async (request, response) => {
    const user = await confirmIdentity(request, response);
    if (user === null) return;
    const { codes, hashes } = createBackupCodes();
    await User.updateOne({ _id: user._id }, { $set: { mfaBackupCodes: hashes } });
    response.status(200).json({ backupCodes: codes });
  });

  return router;
}
