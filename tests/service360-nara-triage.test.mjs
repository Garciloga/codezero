import test from "node:test";
import assert from "node:assert/strict";
import { analyzeTicket, detectLanguage } from "../lib/service360/nara-triage.ts";

test("detects the four supported languages and abstains on short or mixed text", () => {
  assert.equal(detectLanguage("Hola, no puedo entrar a mi cuenta desde ayer, gracias por la ayuda"), "es");
  assert.equal(detectLanguage("Hello, I cannot log in to my account, please help"), "en");
  assert.equal(detectLanguage("Olá, não consigo acessar minha conta, obrigado pela ajuda"), "pt");
  assert.equal(detectLanguage("Bonjour, je ne peux pas accéder à mon compte, merci pour votre aide"), "fr");
  assert.equal(detectLanguage("ok"), null);
});

test("classifies intent, urgency and sentiment across languages", () => {
  const es = analyzeTicket({ subject: "Cobro duplicado", body: "Me cobraron dos veces la factura de este mes. Necesito el reembolso, es inaceptable." });
  assert.equal(es.intent, "billing");
  assert.equal(es.sentiment, "negative");
  assert.equal(es.language, "es");
  const en = analyzeTicket({ subject: "Site down", body: "Our checkout is down right now and all customers see an error. This is urgent!" });
  assert.equal(en.intent, "technical");
  assert.equal(en.urgency, "urgent");
  const pt = analyzeTicket({ subject: "Encomenda", body: "Quando chega a minha encomenda? O rastreio não mostra a entrega. Sem pressa, obrigado." });
  assert.equal(pt.intent, "order");
  assert.equal(pt.urgency, "low");
  const fr = analyzeTicket({ subject: "Annulation", body: "Je souhaite annuler mon abonnement. Merci beaucoup, le service était parfait." });
  assert.equal(fr.intent, "cancellation");
  assert.equal(fr.sentiment, "positive");
});

test("negation and neutral text do not invent signals", () => {
  const neutral = analyzeTicket({ subject: "Saludo", body: "Buenos días, les escribo para saludar al equipo." });
  assert.equal(neutral.intent, null);
  assert.equal(neutral.urgency, "normal");
  assert.equal(neutral.sentiment, "neutral");
  assert.equal(analyzeTicket({ body: "The update was not great, honestly." }).sentiment, "negative");
  assert.equal(analyzeTicket({ body: "No es urgente, cuando puedas revisa mi pedido." }).urgency, "low");
});

test("summary is extractive, bounded and safe on large or empty input", () => {
  const body = "Hola equipo. Llevo tres días esperando. El pedido 1234 no ha llegado y el rastreo no cambia. Saludos cordiales.";
  const result = analyzeTicket({ subject: "Pedido", body });
  assert.ok(result.summary.length >= 1 && result.summary.length <= 2);
  for (const sentence of result.summary) assert.ok(body.includes(sentence) || sentence === "Pedido");
  assert.ok(result.summary.some((s) => s.includes("rastreo")));
  assert.deepEqual(analyzeTicket({ subject: "", body: "" }).summary, []);
  const huge = analyzeTicket({ body: "error ".repeat(50_000) });
  assert.equal(huge.intent, "technical");
  assert.ok(huge.summary.every((s) => s.length <= 240));
});

test("report aggregates counts only, respects the limit and exports CSV", async () => {
  const { triageReport, triageReportCsv } = await import("../lib/service360/nara-triage.ts");
  const tickets = [
    { subject: "Cobro duplicado", description: "Me cobraron dos veces la factura. Es inaceptable." },
    { subject: "Login", description: "I cannot log in to my account, please help." },
    { subject: "Hola", description: "Buenos días, les escribo para saludar." },
  ];
  const report = triageReport(tickets);
  assert.equal(report.sample, 3);
  assert.equal(report.truncated, false);
  assert.equal(report.intents.billing, 1);
  assert.equal(report.intents.account, 1);
  assert.equal(report.intents.none, 1);
  assert.equal(report.negativeByIntent.billing, 1);
  assert.equal(Object.values(report.sentiments).reduce((a, b) => a + b, 0), 3);
  const limited = triageReport(tickets, 2);
  assert.equal(limited.sample, 2);
  assert.equal(limited.truncated, true);
  const csv = triageReportCsv(report, { dimension: "Dimensión", value: "Valor", tickets: "Tickets", negative: "Negativos" });
  assert.match(csv, /^Dimensión,Valor,Tickets,Negativos\n/);
  assert.match(csv, /intent,billing,1,1\n/);
  assert.match(csv, /sample,total,3,\n$/);
  assert.doesNotMatch(csv, /inaceptable|cobraron/);
  assert.equal(triageReport([]).sample, 0);
});
