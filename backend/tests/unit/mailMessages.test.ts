// Spec 021: los tres correos (RF-1, RF-8, RF-11, RNF-5, RNF-7).
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { passwordChangedMail, resetMail, verificationMail } from "../../src/domain/mailMessages.ts";

const input = { publicUrl: "https://ejemplo.cl:7041", token: "T".repeat(43) };

describe("correos (spec 021)", () => {
  test("el enlace usa la dirección configurada y lleva el token en el fragmento", () => {
    assert.match(verificationMail(input).text, new RegExp(`https://ejemplo\\.cl:7041/verificar/correo#${input.token}`));
    assert.match(resetMail(input).text, new RegExp(`https://ejemplo\\.cl:7041/restablecer#${input.token}`));
  });

  test("dicen cuánto dura el enlace", () => {
    assert.match(verificationMail(input).text, /24 horas/);
    assert.match(resetMail(input).text, /30 minutos/);
  });

  test("tienen asunto y el aviso de cambio no lleva enlace", () => {
    for (const mail of [verificationMail(input), resetMail(input), passwordChangedMail()]) {
      assert.ok(mail.subject.includes("TeamMatchUp"));
      assert.ok(mail.text.length > 0);
    }
    assert.doesNotMatch(passwordChangedMail().text, /https?:\/\//);
  });
});
