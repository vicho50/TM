// `Mailer` falso de las pruebas (spec 021, RNF-3): guarda lo enviado y puede fallar. No es prueba.
import assert from "node:assert/strict";
import type { MailIntegration } from "../../src/controllers/email.ts";
import type { Mailer, MailMessage } from "../../src/services/mailer.ts";

export const PUBLIC_URL = "https://pruebas.ejemplo.cl";

export interface FakeMail {
  integration: MailIntegration;
  sent: MailMessage[];
  /** Mientras sea `true`, todo envío falla. */
  failing: boolean;
}

export function fakeMail(): FakeMail {
  const sent: MailMessage[] = [];
  const state: FakeMail = {
    sent,
    failing: false,
    integration: { publicUrl: PUBLIC_URL, mailer: undefined as unknown as Mailer },
  };
  state.integration.mailer = {
    send(message) {
      if (state.failing) return Promise.reject(new Error("sin conexión"));
      sent.push(message);
      return Promise.resolve();
    },
  };
  return state;
}

/** Token del último correo enviado a `to` con esa ruta (`/verificar/correo` o `/restablecer`). */
export function lastToken(mail: FakeMail, to: string, path: string): string {
  const message = mail.sent.filter((m) => m.to === to && m.text.includes(`${path}#`)).at(-1);
  assert.ok(message, `no hay correo a ${to} con ${path}`);
  const token = message.text.split(`${path}#`)[1]?.split("\n")[0];
  assert.ok(token);
  return token;
}
