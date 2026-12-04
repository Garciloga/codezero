import test from "node:test";
import assert from "node:assert/strict";
import { suggestQualityScores } from "../lib/service360/nara-qa.ts";

const upset = { subject: "Cobro duplicado", body: "Me cobraron dos veces la factura. Es inaceptable." };

test("no replies means no suggestion", () => {
  assert.equal(suggestQualityScores({ customer: upset, replies: [], status: "open" }), null);
  assert.equal(suggestQualityScores({ customer: upset, replies: ["   "], status: "open" }), null);
});

test("a complete, empathetic, resolved reply scores high", () => {
  const result = suggestQualityScores({ customer: upset, status: "resolved", replies: [
    "Hola, lamento mucho la molestia. Revisamos tu factura y hemos procesado el reembolso del cobro duplicado. Lo verás en tu cuenta en 3 a 5 días hábiles. Saludos, equipo de atención.",
  ] });
  assert.ok(result.clarity.score >= 3, JSON.stringify(result));
  assert.equal(result.resolution.score, 4);
  assert.ok(result.resolution.reasons.includes("addressesTopic"));
  assert.ok(result.protocol.score >= 3);
  assert.ok(result.protocol.reasons.includes("empathy"));
});

test("short, unresolved, shouting replies and sensitive requests score low", () => {
  const result = suggestQualityScores({ customer: upset, status: "open", replies: ["REVISE SU CUENTA AHORA!!", "Envíe su contraseña."] });
  assert.ok(result.clarity.score <= 1);
  assert.ok(result.clarity.reasons.includes("tooShort"));
  assert.ok(result.resolution.score <= 1);
  assert.ok(result.protocol.reasons.includes("sensitiveRequest"));
  assert.ok(result.protocol.reasons.includes("missingEmpathy"));
  assert.equal(result.protocol.score, 0);
});

test("works in English, Portuguese and French and stays within 0-4", () => {
  for (const [customer, reply] of [
    [{ body: "I cannot log in to my account, please help." }, "Hello, we have processed a reset of your account access. Next step: use the link we sent. Thanks, Support."],
    [{ body: "Não consigo acessar minha conta, ajuda por favor." }, "Olá, processamos a redefinição de acesso da sua conta. Enviamos um link. Atenciosamente, Suporte."],
    [{ body: "Je ne peux pas accéder à mon compte, merci de m'aider." }, "Bonjour, nous avons traité la réinitialisation de votre compte. Nous avons envoyé un lien. Cordialement, le support."],
  ]) {
    const result = suggestQualityScores({ customer, replies: [reply], status: "closed" });
    for (const key of ["clarity", "resolution", "protocol"]) assert.ok(result[key].score >= 0 && result[key].score <= 4);
    assert.ok(result.protocol.reasons.includes("greeting"), reply);
    assert.ok(result.protocol.reasons.includes("closing"), reply);
    assert.ok(result.resolution.score >= 3, reply);
  }
});
