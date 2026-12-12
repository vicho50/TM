// Spec 021: envío por SMTP (transporte falso) y al registro (RF-14, RNF-3).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { createLogMailer, createMailer, createSmtpMailer, sendInBackground } from "../../src/services/mailer.ts";

const message = { to: "ana@dominio.cl", subject: "Asunto", text: "Texto con enlace" };

describe("mailer (spec 021)", () => {
  test("SMTP: entrega el remitente configurado y el mensaje", async () => {
    const sent: unknown[] = [];
    const mailer = createSmtpMailer({
      url: "smtp://localhost",
      from: "TeamMatchUp <no@ejemplo.cl>",
      transport: { sendMail: async (mail) => void sent.push(mail) },
    });
    await mailer.send(message);
    assert.deepStrictEqual(sent, [{ from: "TeamMatchUp <no@ejemplo.cl>", ...message }]);
  });

  test("al registro: escribe destinatario, asunto y texto", async () => {
    const lines: unknown[] = [];
    await createLogMailer({ info: (line) => void lines.push(line) }).send(message);
    assert.equal(lines.length, 1);
    for (const part of [message.to, message.subject, message.text]) assert.ok(String(lines[0]).includes(part));
  });

  test("createMailer elige según el transporte configurado", async () => {
    const lines: unknown[] = [];
    await createMailer({ transport: "log", publicUrl: "http://x" }, { info: (l) => void lines.push(l) }).send(message);
    assert.equal(lines.length, 1);
  });

  test("un envío en segundo plano que falla solo se registra, sin el texto ni el destinatario", async () => {
    const errors: unknown[][] = [];
    sendInBackground(
      { send: () => Promise.reject(new Error("sin conexión")) },
      message,
      { error: (...parts) => void errors.push(parts) },
    );
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(errors.length, 1);
    const written = JSON.stringify(errors);
    assert.ok(written.includes("sin conexión"));
    assert.ok(!written.includes(message.to));
    assert.ok(!written.includes(message.text));
  });
});
