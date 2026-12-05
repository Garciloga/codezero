import assert from "node:assert/strict";
import test from "node:test";
import { describeWhatsAppMessage, isWhatsAppServiceWindowOpen, buildWhatsAppTemplatePayload } from "../lib/service360/whatsapp.ts";
import { providerStatus, outboundMode, SERVICE360_PROVIDERS, providerSupports } from "../lib/service360/providers.ts";
import { sanitizeEmailHtml, validateAttachment, parseRecipientList, withSignature, isAutomatedEmail } from "../lib/service360/content-safety.ts";
import { isWithinBusinessHours, renderIvrTwiml, selectVoiceAgent, canRecordCall, voiceBudgetDecision, isMissedCall } from "../lib/service360/telephony.ts";
import { validateWidgetConfig, isWidgetOriginAllowed, widgetInstallSnippet, widgetSpamVerdict, widgetTextColor, normalizeOrigin } from "../lib/service360/widget.ts";
import { triageTicket, summarizeConversation, recurringCauses } from "../lib/nara/service360-triage.ts";
import { firstContactResolution, reopenRate, callAbandonment, occupancy, costPerTicket, creationHeatmap, trend, volumeByChannel } from "../lib/service360/advanced-metrics.ts";
import { decideModuleAccess, checkConsumption, canAssignSeat, licenseSummary } from "../lib/service360/licensing.ts";

test("WhatsApp media, voice notes, location and interactive replies become ticket text", () => {
  assert.equal(describeWhatsAppMessage({ type: "image", image: { id: "123", caption: "Factura" } }), "[Imagen] Factura (media:123)");
  assert.equal(describeWhatsAppMessage({ type: "audio", audio: { id: "9", voice: true } }), "[Nota de voz] (media:9)");
  assert.equal(describeWhatsAppMessage({ type: "document", document: { id: "7", filename: "../a/b.pdf" } }), "[Documento · .._a_b.pdf] (media:7)");
  assert.equal(describeWhatsAppMessage({ type: "image", image: { id: "../x" } }), null);
  assert.match(describeWhatsAppMessage({ type: "location", location: { latitude: 19.4326, longitude: -99.1332, name: "CDMX" } }), /^\[Ubicación\] 19\.432600, -99\.133200 · CDMX$/);
  assert.equal(describeWhatsAppMessage({ type: "location", location: { latitude: 120, longitude: 0 } }), null);
  assert.equal(describeWhatsAppMessage({ type: "interactive", interactive: { button_reply: { id: "a", title: "Sí" } } }), "[Respuesta interactiva] Sí");
  assert.equal(describeWhatsAppMessage({ type: "reaction" }), null);
});

test("WhatsApp 24 h window and approved template payloads", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  assert.equal(isWhatsAppServiceWindowOpen("2026-12-03T12:00:01Z", now), true);
  assert.equal(isWhatsAppServiceWindowOpen("2026-12-03T12:00:00Z", now), false);
  assert.deepEqual(buildWhatsAppTemplatePayload("5215550000001", "order_update", "es_MX", ["42"]).template.components[0].parameters, [{ type: "text", text: "42" }]);
  assert.equal(buildWhatsAppTemplatePayload("+52", "x", "es"), null);
  assert.equal(buildWhatsAppTemplatePayload("5215550000001", "Bad Name", "es"), null);
});

test("provider registry never reports unconfigured or pending providers as active", () => {
  for (const id of SERVICE360_PROVIDERS) assert.notEqual(providerStatus(id, {}), "active");
  assert.equal(providerStatus("instagram", { SERVICE360_INSTAGRAM_CONFIG: "x" }), "pending_adapter");
  assert.equal(providerStatus("whatsapp", { SERVICE360_WHATSAPP_CONFIG: "x" }), "not_configured");
  assert.equal(providerStatus("twilio_voice", { SERVICE360_TWILIO_CONFIG: "x" }), "configured");
  const now = new Date("2026-12-04T12:00:00Z");
  assert.equal(outboundMode("whatsapp", new Date("2026-12-02T00:00:00Z"), now), "template_required");
  assert.equal(outboundMode("messenger", new Date("2026-12-02T00:00:00Z"), now), "blocked");
  assert.equal(outboundMode("resend", null, now), "free_text");
  assert.equal(outboundMode("external_form", null, now), "blocked");
  assert.equal(providerSupports("telegram", "location"), true);
});

test("email HTML sanitizer removes active content and remote fetches", () => {
  const html = sanitizeEmailHtml(`<p onclick="x()">Hola<script>alert(1)</script></p><a href="javascript:alert(1)">x</a><a href="https://ok.test">y</a><img src="https://track.test/p.gif"><img src="cid:logo@brand" alt="Logo"><style>p{}</style><iframe src="x"></iframe>`);
  assert.equal(html, `<p>Hola</p><a>x</a><a href="https://ok.test" rel="noopener noreferrer nofollow" target="_blank">y</a><img src="cid:logo@brand" alt="Logo">`);
  assert.doesNotMatch(sanitizeEmailHtml(`<a href="jav&#x09;ascript:alert(1)">x</a>`), /href/);
});

test("attachments are validated by type, extension and magic bytes", () => {
  const pdf = new TextEncoder().encode("%PDF-1.7 test");
  assert.deepEqual(validateAttachment("Factura.pdf", "application/pdf", pdf), { ok: true, contentType: "application/pdf", filename: "Factura.pdf" });
  assert.equal(validateAttachment("Factura.pdf", "application/pdf", new TextEncoder().encode("MZ...")).reason, "content_mismatch");
  assert.equal(validateAttachment("setup.exe", "application/pdf", pdf).reason, "blocked_extension");
  assert.equal(validateAttachment("doc.exe.pdf", "application/pdf", pdf).reason, "blocked_extension");
  assert.equal(validateAttachment("x.html", "text/html", pdf).reason, "blocked_extension");
  assert.equal(validateAttachment("a.png", "application/pdf", pdf).reason, "extension_mismatch");
  assert.deepEqual(parseRecipientList("A@x.com; a@x.com, b@y.org"), ["a@x.com", "b@y.org"]);
  assert.equal(parseRecipientList("a@x.com, nope"), null);
  assert.equal(withSignature("Hola", { agent: "Ana", brand: "Marca" }), "Hola\n\n-- \nAna\nMarca");
  assert.equal(isAutomatedEmail({ "Auto-Submitted": "auto-replied" }), true);
  assert.equal(isAutomatedEmail({ From: "Mailer <MAILER-DAEMON@x.com>" }), true);
  assert.equal(isAutomatedEmail({ "Auto-Submitted": "no", From: "ana@x.com" }), false);
});

test("telephony: hours, IVR TwiML with consent, routing, budgets", () => {
  const hours = { timeZone: "America/Mexico_City", days: { 1: { open: "09:00", close: "18:00" } }, closedDates: ["2026-12-14"] };
  assert.equal(isWithinBusinessHours(hours, new Date("2026-12-07T16:00:00Z")), true); // Mon 10:00 CDMX
  assert.equal(isWithinBusinessHours(hours, new Date("2026-12-08T16:00:00Z")), false); // Tue
  assert.equal(isWithinBusinessHours(hours, new Date("2026-12-14T16:00:00Z")), false); // closed date
  const ivr = { greeting: "Hola <Marca>", language: "es-MX", recordingNotice: "Esta llamada puede grabarse.", afterHoursMessage: "Fuera de horario.", options: [{ digit: "1", label: "Ventas", departmentId: "d1" }] };
  const twiml = renderIvrTwiml(ivr, "https://x.test/ivr", true);
  assert.ok(twiml.indexOf("puede grabarse") < twiml.indexOf("<Gather"));
  assert.match(twiml, /Hola &lt;Marca&gt;/);
  assert.match(renderIvrTwiml(ivr, "https://x.test/ivr", false), /Fuera de horario.*<Hangup\/>/);
  assert.throws(() => renderIvrTwiml({ ...ivr, options: [...ivr.options, ivr.options[0]] }, "https://x.test", true));
  const agents = [
    { id: "a", departmentIds: ["d1"], skills: [], languages: ["es"], available: true, activeCalls: 0, maxCalls: 1, lastCallEndedAt: 5 },
    { id: "b", departmentIds: ["d1"], skills: ["billing"], languages: ["es"], available: true, activeCalls: 0, maxCalls: 1, lastCallEndedAt: 9 },
    { id: "c", departmentIds: ["d1"], skills: ["billing"], languages: ["en"], available: true, activeCalls: 0, maxCalls: 1 },
  ];
  assert.equal(selectVoiceAgent(agents, { departmentId: "d1", language: "es", skills: ["billing"] }).id, "b");
  assert.equal(selectVoiceAgent(agents, { departmentId: "d2" }), null);
  assert.equal(canRecordCall({ orgRecordingEnabled: true, noticePlayed: false, callerOptedOut: false }), false);
  assert.equal(voiceBudgetDecision({ monthlyLimitCents: 1000, spentCents: 990, maxConcurrentCalls: 5, activeCalls: 0 }, 20), "cost_limit");
  assert.equal(voiceBudgetDecision({ monthlyLimitCents: 1000, spentCents: 0, maxConcurrentCalls: 1, activeCalls: 1 }, 1), "concurrency_limit");
  assert.equal(isMissedCall({ direction: "inbound", outcome: "no-answer" }), true);
});

test("widget: exact origin allowlist, safe snippet, spam guard", () => {
  const config = { channelId: "32000000-0000-4000-8000-000000000001", title: 'Ayuda "Marca"', color: "#ffcc00", position: "bottom-left", welcome: "Hola", allowedOrigins: ["https://tienda.example"] };
  assert.deepEqual(validateWidgetConfig(config), []);
  assert.deepEqual(validateWidgetConfig({ ...config, allowedOrigins: ["https://*.example"] }), ["origins"]);
  assert.equal(normalizeOrigin("http://tienda.example"), null);
  assert.equal(isWidgetOriginAllowed("https://tienda.example", config.allowedOrigins), true);
  assert.equal(isWidgetOriginAllowed("https://tienda.example.evil.test", config.allowedOrigins), false);
  assert.equal(isWidgetOriginAllowed(null, config.allowedOrigins), false);
  assert.match(widgetInstallSnippet("https://garciloga.com", config), /data-title="Ayuda &quot;Marca&quot;"/);
  assert.equal(widgetTextColor("#ffcc00"), "#111827");
  assert.equal(widgetTextColor("#1e1b4b"), "#ffffff");
  const history = [{ at: 0, body: "hola" }, { at: 1000, body: "hola" }];
  assert.equal(widgetSpamVerdict(history, { at: 2000, body: "hola" }), "duplicate");
  assert.equal(widgetSpamVerdict([], { at: 0, body: "a http://1 http://2 http://3 http://4" }), "too_many_links");
});

test("Nara triage separates facts, inferences and approval-gated recommendations", () => {
  const ticket = { id: "t1", subject: "Cobro duplicado en mi factura", priority: "normal", status: "open", createdAt: "2026-12-04T00:00:00Z", dueAt: "2026-12-04T10:00:00Z", reopenedCount: 2,
    messages: [{ direction: "inbound", body: "Es inaceptable, otra vez me hicieron el cargo!! Necesito el reembolso urgente", at: "2026-12-04T00:00:00Z" }] };
  const result = triageTicket(ticket, { now: new Date("2026-12-04T09:00:00Z"), agents: [{ id: "ag", languages: ["es"], skills: [], openTickets: 1, capacity: 5, available: true }],
    neighbors: [{ id: "t2", subject: "Cobro duplicado factura" }] });
  assert.ok(result.facts.some((fact) => fact.includes("Sin primera respuesta")));
  const kinds = Object.fromEntries(result.inferences.map((item) => [item.kind, item.value]));
  assert.equal(kinds.intent, "billing");
  assert.equal(kinds.sentiment, "negative");
  assert.equal(kinds.sla_risk, "at_risk");
  assert.equal(kinds.duplicate, "t2");
  assert.ok(result.recommendations.every((item) => item.requiresApproval));
  assert.deepEqual(result.recommendations.map((item) => item.kind).sort(), ["assignment", "priority", "reply", "training"]);
  assert.equal(triageTicket({ ...ticket, subject: "x", messages: [] }).inferences.length, 1); // only SLA (breached now)
  assert.equal(summarizeConversation(ticket.messages).length, 1);
  assert.deepEqual(recurringCauses([ticket, ticket, ticket]).map((item) => item.intent), ["billing"]);
});

test("advanced indicators return no-data states below the evidence threshold", () => {
  const base = { channel: "whatsapp", agentId: "a", createdAt: "2026-12-07T16:00:00Z", resolvedAt: "2026-12-07T17:00:00Z", reopenedCount: 0, agentReplies: 1 };
  const tickets = Array.from({ length: 5 }, (_, index) => ({ ...base, id: String(index), reopenedCount: index === 0 ? 1 : 0 }));
  assert.deepEqual(firstContactResolution(tickets), { value: 80, sample: 5 });
  assert.deepEqual(reopenRate(tickets), { value: 20, sample: 5 });
  assert.deepEqual(firstContactResolution(tickets.slice(0, 2)), { value: null, sample: 2 });
  assert.deepEqual(callAbandonment([]), { value: null, sample: 0 });
  assert.deepEqual(occupancy([{ openTickets: 3, capacity: 4, available: true }]), { value: 75, sample: 1 });
  assert.deepEqual(costPerTicket({ providerCostCents: null, laborCostCents: 0, resolvedTickets: 9 }), { value: null, sample: 9 });
  assert.equal(creationHeatmap(tickets, "UTC").grid[1][16], 5);
  assert.equal(trend({ value: 80, sample: 5 }, { value: null, sample: 0 }), null);
  assert.deepEqual(volumeByChannel(tickets), [{ channel: "whatsapp", count: 5 }]);
});

test("licensing gates modules, seats and limits without touching prices", () => {
  const license = { status: "active", modules: ["inbox", "email"], seats: 2, assignedSeats: 2, limits: { voice_minutes: 100 }, usage: { voice_minutes: 90 } };
  assert.deepEqual(decideModuleAccess(license, "voice"), { allowed: false, reason: "module_not_included" });
  assert.deepEqual(decideModuleAccess({ ...license, status: "suspended" }, "inbox"), { allowed: false, reason: "suspended" });
  assert.deepEqual(decideModuleAccess(null, "voice", { platformOwner: true }), { allowed: true });
  assert.deepEqual(decideModuleAccess(license, "inbox", { hasSeat: false }), { allowed: false, reason: "no_seat" });
  assert.equal(checkConsumption(license, "voice_minutes", 11).allowed, false);
  assert.equal(checkConsumption(license, "storage_mb", 999).remaining, null);
  assert.equal(canAssignSeat(license), false);
  assert.deepEqual(licenseSummary(license).warnings, ["voice_minutes"]);
});
