// Envíos de la spec 021 que no deben afectar a la petición que los provoca (RF-1; plan, 2.6).
import { verificationMail } from "../domain/mailMessages.ts";
import type { MailIntegration } from "../controllers/email.ts";
import { clock } from "../utils/clock.ts";
import { logger } from "../utils/logger.ts";
import { issueToken } from "./emailTokens.ts";
import { sendInBackground } from "./mailer.ts";

/** Correo de verificación tras registrarse. Un fallo al emitir o enviar solo se registra. */
export async function sendVerification(
  { mailer, publicUrl }: MailIntegration,
  user: { id: string; email: string },
): Promise<void> {
  try {
    const issued = await issueToken(user.id, "verify", clock.now());
    if (!issued.ok) return;
    sendInBackground(mailer, { to: user.email, ...verificationMail({ publicUrl, token: issued.token }) }, logger);
  } catch (error) {
    logger.error("no se pudo preparar la verificación de correo:", error instanceof Error ? error.message : String(error));
  }
}
