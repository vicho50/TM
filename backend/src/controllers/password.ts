// Recuperación de contraseña (spec 021, RF-7 a RF-13; plan, 2.5 y 2.6): `/api/password`.
// Las dos rutas son públicas: quien olvidó la contraseña no tiene sesión.
import { Router } from "express";
import { passwordChangedMail, resetMail } from "../domain/mailMessages.ts";
import { User } from "../models/user.ts";
import { validateForgotPassword, validatePassword, readField } from "../services/credentials.ts";
import { consumeToken, deleteToken, issueToken } from "../services/emailTokens.ts";
import { sendInBackground } from "../services/mailer.ts";
import { checkSecondFactor, factorFailure } from "../services/mfa.ts";
import { hashPassword, verifyPassword } from "../services/passwords.ts";
import { issueSession } from "../services/sessionIssue.ts";
import { CSRF_HEADER, SESSION_MESSAGES } from "../services/sessionToken.ts";
import { clock } from "../utils/clock.ts";
import type { NodeEnv } from "../utils/config.ts";
import { logger } from "../utils/logger.ts";
import { createWithUser } from "../utils/middleware.ts";
import { EMAIL_MESSAGES } from "./email.ts";
import type { MailIntegration } from "./email.ts";

export const PASSWORD_MESSAGES = {
  // RF-7: el mismo texto exista o no la cuenta.
  requested: "si hay una cuenta con ese correo, te enviamos un enlace",
  changed: "tu contraseña cambió",
  wrongCurrent: "la contraseña actual no es correcta",
  same: "la contraseña nueva debe ser distinta de la actual",
} as const;

export interface PasswordRouterOptions {
  jwtSecret: string;
  nodeEnv: NodeEnv;
  now: () => number; // segundos Unix
  mail?: MailIntegration | undefined;
}

export function createPasswordRouter({ jwtSecret, nodeEnv, now, mail }: PasswordRouterOptions): Router {
  const router = Router();
  const withUser = createWithUser({ jwtSecret, now });

  router.post("/forgot", async (request, response) => {
    if (mail === undefined) {
      response.status(503).json({ error: EMAIL_MESSAGES.unavailable });
      return;
    }
    const validation = validateForgotPassword(request.body);
    if (!validation.ok) {
      response.status(400).json({ error: validation.error });
      return;
    }
    const user = await User.findOne({ email: validation.value }, { email: 1 });
    if (user !== null) {
      // RF-12: dentro de los 60 s no se emite ni se envía, y la respuesta es la misma.
      const issued = await issueToken(user._id.toString(), "reset", clock.now());
      if (issued.ok) {
        const content = resetMail({ publicUrl: mail.publicUrl, token: issued.token });
        sendInBackground(mail.mailer, { to: user.email, ...content }, logger);
      }
    }
    response.status(200).json({ message: PASSWORD_MESSAGES.requested });
  });

  router.post("/reset", async (request, response) => {
    if (mail === undefined) {
      response.status(503).json({ error: EMAIL_MESSAGES.unavailable });
      return;
    }
    // La contraseña se valida antes de gastar el enlace (RF-9).
    const password = validatePassword(request.body);
    if (!password.ok) {
      response.status(400).json({ error: password.error });
      return;
    }
    const userId = await consumeToken(readField(request.body, "token"), "reset", clock.now());
    if (userId === null) {
      response.status(400).json({ error: EMAIL_MESSAGES.invalidLink }); // RF-10
      return;
    }
    const passwordHash = await hashPassword(password.value);
    // Una sola escritura: la contraseña nueva y la anulación de las sesiones (RF-11).
    const user = await User.findOneAndUpdate(
      { _id: userId },
      { $set: { passwordHash }, $inc: { sessionVersion: 1 } },
      { returnDocument: "after", projection: { email: 1 } },
    );
    if (user === null) {
      response.status(400).json({ error: EMAIL_MESSAGES.invalidLink });
      return;
    }
    await deleteToken(userId, "change"); // spec 022: quien tenía la cuenta no puede confirmar después
    sendInBackground(mail.mailer, { to: user.email, ...passwordChangedMail() }, logger);
    response.status(200).json({ message: PASSWORD_MESSAGES.changed });
  });

  // Spec 027 (RF-1 a RF-3, RF-8, RF-9): cambio con sesión; no necesita envío de correos.
  router.post("/change", withUser, async (request, response) => {
    const user = await User.findById(request.userId);
    if (user === null) {
      response.status(401).json({ error: SESSION_MESSAGES.invalidToken });
      return;
    }
    const current = readField(request.body, "currentPassword");
    if (typeof current !== "string" || !(await verifyPassword(current, user.passwordHash))) {
      response.status(400).json({ error: PASSWORD_MESSAGES.wrongCurrent });
      return;
    }
    const password = validatePassword(request.body, "newPassword");
    if (!password.ok) {
      response.status(400).json({ error: password.error });
      return;
    }
    if (password.value === current) {
      response.status(400).json({ error: PASSWORD_MESSAGES.same });
      return;
    }
    if (user.mfaEnabled === true) {
      const code = readField(request.body, "code");
      const input = { userId: user.id, code, jwtSecret, now: clock.now(), mailer: mail?.mailer };
      const result = await checkSecondFactor(input);
      if (result !== "ok") {
        const failure = factorFailure(result);
        response.status(failure.status).json({ error: failure.error });
        return;
      }
    }
    const passwordHash = await hashPassword(password.value);
    // Condicionada al hash comprobado: si otra petición lo cambió entre medio, esta no escribe.
    const updated = await User.findOneAndUpdate(
      { _id: user._id, passwordHash: user.passwordHash },
      { $set: { passwordHash }, $inc: { sessionVersion: 1 } },
      { returnDocument: "after" },
    );
    if (updated === null) {
      response.status(400).json({ error: PASSWORD_MESSAGES.wrongCurrent });
      return;
    }
    await deleteToken(updated.id, "reset");
    await deleteToken(updated.id, "change");
    // RF-3: las demás sesiones caen; esta sigue, con el mismo comprobante.
    issueSession(response, updated, { jwtSecret, nodeEnv, nowSeconds: now(), csrf: request.get(CSRF_HEADER) });
    if (mail !== undefined) {
      sendInBackground(mail.mailer, { to: updated.email, ...passwordChangedMail() }, logger);
    }
    response.status(200).json({ message: PASSWORD_MESSAGES.changed });
  });

  return router;
}
