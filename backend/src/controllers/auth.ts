// Autenticación: `POST /api/auth/login` (plan §3.6), `GET /api/auth/me` (§3.7) y
// `POST /api/auth/logout` (§3.8).
// RF-7, RF-8, RF-9, RF-13, RF-14, RF-16, RF-18, RF-19, RF-25, RF-26, RNF-2, RNF-4, RNF-5.
// - Login y logout son públicos; `me` es protegida con `withUser` (RF-26). El inicio de
//   sesión no escribe en la base: la credencial es sin estado (RNF-5).
// - Los atributos de la cookie salen siempre de `sessionCookieOptions` (D8), así el borrado
//   coincide con la emisión y `Secure` solo aparece en producción (RNF-2).
import { Router } from "express";
import { accountRecoveredMail } from "../domain/mailMessages.ts";
import { User, toOwnUserJson } from "../models/user.ts";
import { MESSAGES, readField, validateLogin, validateRecovery } from "../services/credentials.ts";
import { sendVerification } from "../services/emailDelivery.ts";
import { deleteTokens, isDuplicateKeyError } from "../services/emailTokens.ts";
import { sendInBackground } from "../services/mailer.ts";
import { checkSecondFactor, factorFailure, failAttempt, reserveAttempt } from "../services/mfa.ts";
import { hashBackupCode } from "../services/mfaSecrets.ts";
import { hashPassword, verifyPassword } from "../services/passwords.ts";
import { issueSession } from "../services/sessionIssue.ts";
import {
  SESSION_COOKIE,
  SESSION_MESSAGES,
  checkMfaChallenge,
  sessionCookieOptions,
  signMfaChallenge,
} from "../services/sessionToken.ts";
import { clock } from "../utils/clock.ts";
import type { NodeEnv } from "../utils/config.ts";
import { logger } from "../utils/logger.ts";
import { createWithUser } from "../utils/middleware.ts";
import type { MailIntegration } from "./email.ts";

export const ACCESS_MESSAGES = {
  restartLogin: "vuelve a escribir tu correo y contraseña",
  // RNF-3: el mismo texto exista o no la cuenta, tenga o no segundo factor y falle lo que falle.
  recoveryDenied: "los datos no permiten recuperar la cuenta",
  recovered: "tu cuenta se recuperó: entra con el correo y la contraseña nuevos",
} as const;

export interface AuthRouterOptions {
  jwtSecret: string;
  nodeEnv: NodeEnv;
  now: () => number; // segundos Unix
  mail?: MailIntegration | undefined;
}

export function createAuthRouter({ jwtSecret, nodeEnv, now, mail }: AuthRouterOptions): Router {
  const router = Router();
  const cookieOptions = sessionCookieOptions(nodeEnv);
  const withUser = createWithUser({ jwtSecret, now });

  router.post("/login", async (request, response) => {
    const validation = validateLogin(request.body);
    if (!validation.ok) {
      // RF-18, RF-19: sin consultar usuarios.
      response.status(400).json({ error: validation.error });
      return;
    }
    const { email, password } = validation.value; // correo ya normalizado (RF-7)

    // `email` es siempre un string: nunca llega un objeto como filtro (RF-19).
    const user = await User.findOne({ email });
    // RF-9: mismo código y mensaje si el correo no existe o la contraseña no coincide.
    // `verifyPassword` no compara si la contraseña supera 72 bytes.
    if (user === null || !(await verifyPassword(password, user.passwordHash))) {
      response.status(401).json({ error: MESSAGES.badCredentials });
      return;
    }

    // Spec 022, RF-3: con segundo factor no se abre sesión todavía.
    if (user.mfaEnabled === true) {
      const challenge = signMfaChallenge(user.id, user.sessionVersion ?? 0, jwtSecret, now());
      response.status(200).json({ mfaRequired: true, challenge });
      return;
    }

    // RF-8, RF-25: credencial y comprobante nuevos en cada inicio; reemplazan los anteriores.
    // Spec 021, RF-11: la versión sale del mismo documento que el hash comprobado.
    issueSession(response, user, { jwtSecret, nodeEnv, nowSeconds: now() });
    response.status(200).json(toOwnUserJson(user)); // sin hash, credencial ni comprobante (RNF-4)
  });

  // Spec 022, RF-3 a RF-5: segundo paso del inicio de sesión.
  router.post("/mfa", async (request, response) => {
    const challenge = checkMfaChallenge(readField(request.body, "challenge"), jwtSecret, now());
    const user = challenge === null ? null : await User.findById(challenge.userId);
    if (
      challenge === null ||
      user === null ||
      user.mfaEnabled !== true ||
      (user.sessionVersion ?? 0) !== challenge.sessionVersion
    ) {
      response.status(401).json({ error: ACCESS_MESSAGES.restartLogin });
      return;
    }
    const code = readField(request.body, "code");
    const mailer = mail?.mailer;
    const result = await checkSecondFactor({ userId: user.id, code, jwtSecret, now: clock.now(), mailer });
    if (result !== "ok") {
      const failure = factorFailure(result);
      response.status(failure.status).json({ error: failure.error });
      return;
    }
    issueSession(response, user, { jwtSecret, nodeEnv, nowSeconds: now() });
    response.status(200).json(toOwnUserJson(user));
  });

  // Spec 022, RF-12, RF-13: sin correo ni contraseña, con un código de respaldo. No abre sesión.
  router.post("/recover", async (request, response) => {
    const validation = validateRecovery(request.body);
    if (!validation.ok) {
      response.status(400).json({ error: validation.error });
      return;
    }
    const { email, code, newEmail, password } = validation.value;
    const deny = (): void => {
      response.status(400).json({ error: ACCESS_MESSAGES.recoveryDenied });
    };
    const taken = (): void => {
      response.status(400).json({ error: MESSAGES.emailTaken });
    };

    const user = await User.findOne({ email });
    if (user === null || user.mfaEnabled !== true) return deny();
    const instant = clock.now();
    const attempt = await reserveAttempt(user.id, "recovery", instant);
    if (attempt === null) return deny();
    const hash = hashBackupCode(code);
    if (user.mfaBackupCodes?.includes(hash) !== true) {
      await failAttempt(user.id, "recovery", attempt, instant);
      return deny();
    }
    const changesEmail = newEmail !== user.email;
    // Antes de gastar el código: un correo ocupado no debe costar uno.
    if (changesEmail && (await User.exists({ email: newEmail })) !== null) return taken();

    const passwordHash = await hashPassword(password);
    let updated;
    try {
      updated = await User.findOneAndUpdate(
        { _id: user._id, mfaBackupCodes: hash },
        {
          $set: {
            email: newEmail,
            passwordHash,
            recoveryFailures: 0,
            recoveryLockedUntil: null,
            ...(changesEmail ? { emailVerifiedAt: null } : {}),
          },
          $pull: { mfaBackupCodes: hash },
          $inc: { sessionVersion: 1 },
        },
        { returnDocument: "after" },
      );
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      return taken();
    }
    if (updated === null) return deny(); // otro uso del mismo código ganó

    await deleteTokens(updated.id); // los enlaces enviados al correo anterior dejan de servir
    if (mail !== undefined) {
      const content = accountRecoveredMail(updated.mfaBackupCodes?.length ?? 0);
      sendInBackground(mail.mailer, { to: user.email, ...content }, logger);
      if (changesEmail) await sendVerification(mail, { id: updated.id, email: updated.email });
    }
    response.status(200).json({ message: ACCESS_MESSAGES.recovered });
  });

  // RF-13: datos propios tal como están guardados ahora; la identidad sale solo de la
  // credencial (RF-15), nunca de la consulta ni del cuerpo.
  router.get("/me", withUser, async (request, response) => {
    const userId = request.userId;
    const user = userId === undefined ? null : await User.findById(userId);
    if (user === null) {
      // Borrado entre la revisión de `withUser` y esta consulta (RF-22).
      response.status(401).json({ error: SESSION_MESSAGES.invalidToken });
      return;
    }
    response.status(200).json(toOwnUserJson(user)); // con correo, sin hash (RNF-4)
  });

  // RF-14: no revisa la credencial ni el comprobante; siempre borra la cookie.
  router.post("/logout", (_request, response) => {
    response.clearCookie(SESSION_COOKIE, cookieOptions);
    response.status(200).json({ message: "sesión cerrada" });
  });

  return router;
}
