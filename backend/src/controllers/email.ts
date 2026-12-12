// Verificación de correo (spec 021, RF-2 a RF-6, RF-13, RF-15, RF-16; plan, 2.5): `/api/email`.
// - `GET /` dice si la instancia puede enviar correos (público: lo usa la pantalla de acceso).
// - `POST /verification` reenvía el enlace al usuario de la sesión.
// - `POST /verification/confirm` es pública: quien abre el enlace puede no tener sesión; la prueba
//   de identidad es el token.
import { Router } from "express";
import { emailChangeMail, emailChangedMail, verificationMail } from "../domain/mailMessages.ts";
import { User } from "../models/user.ts";
import { readField, validateNewEmail } from "../services/credentials.ts";
import {
  consumeChangeToken,
  consumeToken,
  deleteTokens,
  isDuplicateKeyError,
  issueToken,
  releaseToken,
} from "../services/emailTokens.ts";
import { sendInBackground } from "../services/mailer.ts";
import type { Mailer } from "../services/mailer.ts";
import { MFA_MESSAGES, checkSecondFactor, factorFailure } from "../services/mfa.ts";
import { verifyPassword } from "../services/passwords.ts";
import { SESSION_MESSAGES } from "../services/sessionToken.ts";
import { clock } from "../utils/clock.ts";
import { logger } from "../utils/logger.ts";
import { createWithUser } from "../utils/middleware.ts";

export interface MailIntegration {
  mailer: Mailer;
  /** Origen de la instancia, sin barra final (RNF-7). */
  publicUrl: string;
}

export const EMAIL_MESSAGES = {
  unavailable: "el envío de correos no está disponible",
  alreadyVerified: "tu correo ya está verificado",
  wait: (seconds: number) => `espera ${seconds} segundos antes de pedir otro correo`,
  sendFailed: "no se pudo enviar el correo, inténtalo de nuevo",
  sent: "te enviamos un correo",
  invalidLink: "el enlace no es válido o ya caducó",
  verified: "tu correo quedó verificado",
  // Spec 022 (RF-10, RNF-3): el mismo texto aunque el correo ya sea de otra cuenta.
  changeSent: "si el correo está disponible, te enviamos un enlace de confirmación",
  sameEmail: "ese ya es tu correo",
  changed: "tu correo cambió",
} as const;

export interface EmailRouterOptions {
  jwtSecret: string;
  now: () => number; // segundos Unix
  mail?: MailIntegration | undefined;
}

export function createEmailRouter({ jwtSecret, now, mail }: EmailRouterOptions): Router {
  const router = Router();
  const withUser = createWithUser({ jwtSecret, now });

  router.get("/", (_request, response) => {
    response.status(200).json({ available: mail !== undefined });
  });

  router.post("/verification", withUser, async (request, response) => {
    if (mail === undefined) {
      response.status(503).json({ error: EMAIL_MESSAGES.unavailable });
      return;
    }
    const user = await User.findById(request.userId);
    if (user === null) {
      response.status(401).json({ error: SESSION_MESSAGES.invalidToken });
      return;
    }
    if (user.emailVerifiedAt != null) {
      response.status(400).json({ error: EMAIL_MESSAGES.alreadyVerified }); // RF-16
      return;
    }
    const issued = await issueToken(user.id, "verify", clock.now());
    if (!issued.ok) {
      response.setHeader("Retry-After", String(issued.retryAfterSeconds));
      response.status(429).json({ error: EMAIL_MESSAGES.wait(issued.retryAfterSeconds) }); // RF-6
      return;
    }
    try {
      await mail.mailer.send({ to: user.email, ...verificationMail({ publicUrl: mail.publicUrl, token: issued.token }) });
    } catch (error) {
      logger.error("no se pudo enviar un correo:", error instanceof Error ? error.message : String(error));
      await releaseToken(user.id, "verify", issued.token); // RF-15
      response.status(503).json({ error: EMAIL_MESSAGES.sendFailed });
      return;
    }
    response.status(200).json({ message: EMAIL_MESSAGES.sent });
  });

  router.post("/verification/confirm", async (request, response) => {
    if (mail === undefined) {
      response.status(503).json({ error: EMAIL_MESSAGES.unavailable });
      return;
    }
    const userId = await consumeToken(readField(request.body, "token"), "verify", clock.now());
    // El usuario pudo eliminarse con el enlace pendiente: entonces tampoco sirve.
    const updated =
      userId === null ? null : await User.updateOne({ _id: userId }, { $set: { emailVerifiedAt: clock.now() } });
    if (updated === null || updated.matchedCount === 0) {
      response.status(400).json({ error: EMAIL_MESSAGES.invalidLink }); // RF-3
      return;
    }
    response.status(200).json({ message: EMAIL_MESSAGES.verified });
  });

  // Spec 022, RF-8, RF-10, RF-11: pide el cambio; el correo no cambia hasta confirmar el enlace.
  router.post("/change", withUser, async (request, response) => {
    if (mail === undefined) {
      response.status(503).json({ error: EMAIL_MESSAGES.unavailable });
      return;
    }
    const newEmail = validateNewEmail(request.body);
    if (!newEmail.ok) {
      response.status(400).json({ error: newEmail.error });
      return;
    }
    const user = await User.findById(request.userId);
    if (user === null) {
      response.status(401).json({ error: SESSION_MESSAGES.invalidToken });
      return;
    }
    if (newEmail.value === user.email) {
      response.status(400).json({ error: EMAIL_MESSAGES.sameEmail });
      return;
    }
    const password = readField(request.body, "password");
    if (typeof password !== "string" || !(await verifyPassword(password, user.passwordHash))) {
      response.status(400).json({ error: MFA_MESSAGES.wrongPassword });
      return;
    }
    if (user.mfaEnabled === true) {
      const code = readField(request.body, "code");
      const input = { userId: user.id, code, jwtSecret, now: clock.now(), mailer: mail.mailer };
      const result = await checkSecondFactor(input);
      if (result !== "ok") {
        const failure = factorFailure(result);
        response.status(failure.status).json({ error: failure.error });
        return;
      }
    }
    // El enlace se emite siempre, así la espera de 60 s no distingue un correo ocupado.
    const issued = await issueToken(user.id, "change", clock.now(), newEmail.value);
    if (!issued.ok) {
      response.setHeader("Retry-After", String(issued.retryAfterSeconds));
      response.status(429).json({ error: EMAIL_MESSAGES.wait(issued.retryAfterSeconds) });
      return;
    }
    if ((await User.exists({ email: newEmail.value })) === null) {
      const content = emailChangeMail({ publicUrl: mail.publicUrl, token: issued.token });
      sendInBackground(mail.mailer, { to: newEmail.value, ...content }, logger);
    }
    response.status(200).json({ message: EMAIL_MESSAGES.changeSent });
  });

  // RF-9: pública, como la verificación: la prueba es el token que llegó al correo nuevo.
  router.post("/change/confirm", async (request, response) => {
    if (mail === undefined) {
      response.status(503).json({ error: EMAIL_MESSAGES.unavailable });
      return;
    }
    const invalid = (): void => {
      response.status(400).json({ error: EMAIL_MESSAGES.invalidLink });
    };
    const change = await consumeChangeToken(readField(request.body, "token"), clock.now());
    if (change === null) return invalid();
    let previous;
    try {
      // Devuelve el documento anterior, con el correo al que hay que avisar.
      previous = await User.findOneAndUpdate(
        { _id: change.userId },
        { $set: { email: change.newEmail, emailVerifiedAt: clock.now() } },
        { projection: { email: 1 } },
      ).lean();
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      return invalid(); // RF-10: se ocupó entre medio
    }
    if (previous === null) return invalid();
    await deleteTokens(change.userId); // los enlaces enviados al correo anterior dejan de servir
    sendInBackground(mail.mailer, { to: previous.email, ...emailChangedMail() }, logger);
    response.status(200).json({ message: EMAIL_MESSAGES.changed });
  });

  return router;
}
