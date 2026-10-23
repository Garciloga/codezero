import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applies, complianceMatrix, complianceStatus, conflicts, parseLocal, parseProjectForm, parseRequirementForm, parseSessionForm, talentCoreEnabled, talentError } from "../lib/talent-core.ts";

const sql = readFileSync("supabase/migrations/20261026090000_rv3_talent_core.sql", "utf8");
const now = Date.parse("2026-11-10T12:00:00Z");
const req = (extra = {}) => ({ id: "r", name: "Seguridad", norm_label: null, credential_id: "c", target_roles: [], target_job_title: null, grace_days: 30, active: true, created_at: "2026-11-01T00:00:00Z", ...extra });
const aw = (user, expires, extra = {}) => ({ id: user + expires, credential_id: "c", user_id: user, awarded_at: "2026-01-01T00:00:00Z", expires_at: expires, superseded_at: null, revoked_at: null, ...extra });

test("flag is off unless exactly 1", () => {
  assert.equal(talentCoreEnabled({}), false);
  assert.equal(talentCoreEnabled({ GARCILOGA_TALENT_CORE_ENABLED: "true" }), false);
  assert.equal(talentCoreEnabled({ GARCILOGA_TALENT_CORE_ENABLED: "1" }), true);
});

test("compliance applies by role, job title, employees only and active requirements", () => {
  const m = { user_id: "u", role: "learner", job_title: "Soporte", member_kind: "employee" };
  assert.equal(applies(req(), m), true);
  assert.equal(applies(req({ target_roles: ["manager"] }), m), false);
  assert.equal(applies(req({ target_job_title: " soporte " }), m), true);
  assert.equal(applies(req({ target_job_title: "Ventas" }), m), false);
  assert.equal(applies(req(), { ...m, member_kind: "partner" }), false);
  assert.equal(applies(req({ active: false }), m), false);
});

test("compliance status: credential state first, then grace period", () => {
  assert.equal(complianceStatus(req(), [aw("u", "2027-06-01T00:00:00Z")], now), "compliant");
  assert.equal(complianceStatus(req(), [aw("u", "2026-11-20T00:00:00Z")], now), "expiring");
  assert.equal(complianceStatus(req(), [aw("u", "2027-06-01T00:00:00Z", { revoked_at: "2026-11-02T00:00:00Z" })], now), "due");
  assert.equal(complianceStatus(req({ grace_days: 0 }), [aw("u", "2026-11-01T00:00:00Z")], now), "overdue");
  const { counts, rate } = complianceMatrix([req({ grace_days: 0 })], [{ user_id: "a", role: "learner", job_title: null }, { user_id: "b", role: "learner", job_title: null }], [aw("a", "2027-06-01T00:00:00Z")], now);
  assert.deepEqual(counts, { compliant: 1, expiring: 0, due: 0, overdue: 1 });
  assert.equal(rate, 50);
  assert.equal(complianceMatrix([], [], [], now).rate, null);
});

test("schedule conflicts include enrolled sessions and declared unavailability, not the same session", () => {
  const slot = { id: "s", starts_at: "2026-11-11T10:00:00Z", ends_at: "2026-11-11T12:00:00Z" };
  const busy = [
    { user_id: "a", session_id: "x", starts_at: "2026-11-11T11:00:00Z", ends_at: "2026-11-11T13:00:00Z" },
    { user_id: "b", starts_at: "2026-11-10T00:00:00Z", ends_at: "2026-11-12T00:00:00Z" },
    { user_id: "c", session_id: "s", starts_at: slot.starts_at, ends_at: slot.ends_at },
    { user_id: "d", starts_at: "2026-11-11T12:00:00Z", ends_at: "2026-11-11T13:00:00Z" },
  ];
  assert.deepEqual([...conflicts(slot, busy)].sort(), ["a", "b"]);
});

test("datetime-local is converted with the browser offset", () => {
  assert.equal(parseLocal("2026-11-11T10:00", 360), "2026-11-11T16:00:00.000Z");
  assert.equal(parseLocal("2026-11-11 10:00", 360), null);
  assert.equal(parseLocal("2026-11-11T10:00", 9999), null);
});

test("form parsers reject invalid input", () => {
  assert.ok(parseSessionForm({ title: "Servicio", starts: "2026-11-11T10:00", ends: "2026-11-11T12:00", tz: "0", capacity: "10", location: "" }, now));
  assert.equal(parseSessionForm({ title: "Servicio", starts: "2026-11-11T10:00", ends: "2026-11-11T23:00", tz: "0", capacity: "10", location: "" }, now), null);
  assert.equal(parseSessionForm({ title: "Servicio", starts: "2026-11-01T10:00", ends: "2026-11-01T11:00", tz: "0", capacity: "10", location: "" }, now), null);
  assert.deepEqual(parseProjectForm({ title: "Piloto", summary: "Proyecto interno de mejora del soporte", skills: "a, b, a", slots: "2", hours: "4" }).skills, ["a", "b"]);
  assert.equal(parseProjectForm({ title: "P", summary: "corto", skills: "", slots: "0", hours: "50" }), null);
  assert.equal(parseRequirementForm({ name: "Seguridad", norm: "", credential: "c", roles: ["ceo"], job_title: "", grace: "30" }), null);
  assert.equal(parseRequirementForm({ name: "Seguridad", norm: "NOM", credential: "c", roles: ["learner"], job_title: "", grace: "30" }).norm, "NOM");
});

test("error mapping prefers the most specific code", () => {
  assert.equal(talentError({ message: "FORBIDDEN_TARGET" }), "FORBIDDEN_TARGET");
  assert.equal(talentError({ message: "FORBIDDEN" }), "FORBIDDEN");
  assert.equal(talentError({ code: "23505" }), "DUPLICATE_NAME");
  assert.equal(talentError({ message: "boom" }), "SAVE_FAILED");
});

test("SQL: read-only for authenticated, no self review, cross-tenant checks, disabled reminder schedule", () => {
  assert.doesNotMatch(sql, /grant (insert|update|delete|all)[^;]*to authenticated/);
  assert.match(sql, /c\.organization_id=p_org and c\.active\) then raise exception 'INVALID_CREDENTIAL'/);
  assert.match(sql, /SCHEDULE_CONFLICT/);
  assert.match(sql, /check\(evaluated_by is null or evaluated_by<>user_id\)/);
  assert.match(sql, /EVIDENCE_REQUIRED/);
  assert.match(sql, /'compliance\.reminders',1440,450,200,false/);
  for (const t of ["compliance_requirements", "training_sessions", "training_session_enrollments", "training_unavailability", "internal_projects", "internal_project_participants"])
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
});

test("routes and runner are wired behind the flag", () => {
  const route = readFileSync("app/api/teams/talent/route.ts", "utf8");
  assert.match(route, /if\(!workspaceEnabled\(\)\|\|!talentCoreEnabled\(\)\)return new Response\(null,\{status:404\}\)/);
  assert.match(route, /trustedWorkspaceMutation/);
  for (const p of ["compliance", "schedule", "projects"]) assert.match(readFileSync(`app/teams/[organizationId]/${p}/page.tsx`, "utf8"), /talentCoreEnabled\(\)\)notFound\(\)/);
  assert.match(readFileSync("lib/ops-server.ts", "utf8"), /rpc\('compliance_overdue_reminders'\)/);
});

import { allowedWebhook, buildIcs, parseConnectorForm, passportDays, tokenHash, validToken, webhookBody, newToken } from "../lib/passport-connect.ts";
const sql2 = readFileSync("supabase/migrations/20261026100000_rv3_passport_connect.sql", "utf8");

test("webhook allowlist blocks other hosts, credentials, ports and http", () => {
  assert.equal(allowedWebhook("slack", "https://hooks.slack.com/services/T0/B0/abc"), true);
  assert.equal(allowedWebhook("slack", "http://hooks.slack.com/services/T0/B0/abc"), false);
  assert.equal(allowedWebhook("slack", "https://hooks.slack.com.evil.io/services/T0"), false);
  assert.equal(allowedWebhook("slack", "https://user:pw@hooks.slack.com/services/T0"), false);
  assert.equal(allowedWebhook("slack", "https://hooks.slack.com:8443/services/T0"), false);
  assert.equal(allowedWebhook("teams", "https://prod-01.westus.logic.azure.com:443/workflows/a/triggers/manual/paths/invoke?sig=1"), true);
  assert.equal(allowedWebhook("teams", "https://acme.webhook.office.com/webhookb2/x"), true);
  assert.equal(allowedWebhook("teams", "https://169.254.169.254/latest"), false);
  assert.equal(allowedWebhook("teams", "https://hooks.slack.com/services/T0"), false);
});

test("connector form needs a known provider, events and an allowed URL", () => {
  assert.ok(parseConnectorForm({ provider: "slack", label: "#formacion", url: "https://hooks.slack.com/services/T0/B0/x", events: ["training.scheduled"] }));
  assert.equal(parseConnectorForm({ provider: "slack", label: "#formacion", url: "https://hooks.slack.com/services/T0/B0/x", events: ["leak.everything"] }), null);
  assert.equal(parseConnectorForm({ provider: "discord", label: "#f", url: "https://hooks.slack.com/services/T0", events: ["training.scheduled"] }), null);
});

test("webhook bodies carry only the text and link", () => {
  assert.deepEqual(webhookBody("slack", "Nueva sesión", "https://x.test/a"), { text: "Nueva sesión\n<https://x.test/a|Abrir en Garciloga>" });
  const teams = webhookBody("teams", "Nueva sesión", "https://x.test/a");
  assert.equal(teams.attachments[0].content.type, "AdaptiveCard");
});

test("tokens are random hex and only their hash is stored", () => {
  const t = newToken();
  assert.ok(validToken(t)); assert.notEqual(newToken(), t);
  assert.equal(tokenHash(t).length, 64); assert.notEqual(tokenHash(t), t);
  assert.equal(validToken("../etc"), false);
  assert.equal(passportDays("30"), 30); assert.equal(passportDays("31"), null);
});

test("ICS feed escapes text, folds long lines and marks cancellations", () => {
  const ics = buildIcs([{ id: "s1", title: "Servicio; nivel 1, básico", starts_at: "2026-11-11T10:00:00Z", ends_at: "2026-11-11T12:00:00Z", location: "Sala " + "x".repeat(120), status: "cancelled", updated_at: "2026-11-01T00:00:00Z" }], "https://app.test/");
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/); assert.ok(ics.includes("SUMMARY:Servicio\\; nivel 1\\, básico"));
  assert.match(ics, /DTSTART:20261111T100000Z/); assert.match(ics, /STATUS:CANCELLED/);
  for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
});

test("SQL: secrets not client-readable, live passport status, delivery logged, digest disabled", () => {
  assert.match(sql2, /grant select\(id,organization_id,provider,label,events,consent_by,consent_at,revoked_at,created_at\) on public\.organization_connectors to authenticated/);
  assert.doesNotMatch(sql2, /grant select on public\.(organization_connectors|skill_passports|calendar_feeds) to authenticated/);
  assert.match(sql2, /when w\.revoked_at is not null then 'revoked'/);
  assert.match(sql2, /'connect\.digest',10080,600,200,false/);
  assert.match(readFileSync("lib/ops-server.ts", "utf8"), /redirect:'manual'/);
  assert.match(readFileSync("app/passport/[token]/page.tsx", "utf8"), /talentCoreEnabled\(\)\|\|!validToken\(token\)\)notFound\(\)/);
});
