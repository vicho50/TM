// Envío de correos (spec 021, RF-14, RNF-3, RNF-6). Única pieza que usa `nodemailer` y, con
// `SMTP_URL`, la red. Las pruebas usan un `Mailer` falso: nunca hay envíos reales.
import nodemailer from "nodemailer";
import type { MailContent } from "../domain/mailMessages.ts";
import type { MailConfig } from "../utils/config.ts";
import type { Logger } from "../utils/logger.ts";

/** Plazo de cada fase de la conexión SMTP: el reenvío lo espera dentro de una petición. */
export const SMTP_TIMEOUT_MS = 8_000;

export interface MailMessage extends MailContent {
  to: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/** Lo que `createSmtpMailer` usa de un transporte de `nodemailer`. */
export interface MailTransport {
  sendMail(mail: { from: string; to: string; subject: string; text: string }): Promise<unknown>;
}

export interface SmtpMailerOptions {
  url: string;
  from: string;
  /** Las pruebas lo sustituyen. */
  transport?: MailTransport | undefined;
}

export function createSmtpMailer({ url, from, transport }: SmtpMailerOptions): Mailer {
  const sender: MailTransport =
    transport ??
    nodemailer.createTransport({
      url,
      connectionTimeout: SMTP_TIMEOUT_MS,
      greetingTimeout: SMTP_TIMEOUT_MS,
      socketTimeout: SMTP_TIMEOUT_MS,
    });
  return {
    async send({ to, subject, text }) {
      await sender.sendMail({ from, to, subject, text });
    },
  };
}

/** RF-14: solo en desarrollo; escribe el correo (con su enlace) en el registro. */
export function createLogMailer(log: Pick<Logger, "info">): Mailer {
  return {
    send({ to, subject, text }) {
      log.info(`correo (no enviado) para ${to}\nAsunto: ${subject}\n${text}`);
      return Promise.resolve();
    },
  };
}

export function createMailer(config: MailConfig, log: Pick<Logger, "info">): Mailer {
  return config.transport === "smtp" ? createSmtpMailer({ url: config.url, from: config.from }) : createLogMailer(log);
}

/**
 * Envía sin hacer esperar a la petición (plan 021, D-7). Un fallo solo se registra, sin el
 * destinatario ni el texto, que lleva el enlace.
 */
export function sendInBackground(mailer: Mailer, message: MailMessage, log: Pick<Logger, "error">): void {
  void mailer.send(message).catch((error: unknown) => {
    log.error("no se pudo enviar un correo:", error instanceof Error ? error.message : String(error));
  });
}
