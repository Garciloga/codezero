import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyScimPatch, domainOf, icsBusy, integrationsEnabled, parseScimUser, privateAddress, publicHttpsUrl, scimFilter, scimUser, seal, unseal, verifyWebhookSignature, webhookSignature } from "../lib/integrations-core.ts";

const KEY = "k".repeat(40);
test("flag needs talent core, integrations switch and an encryption key", () => {
  assert.equal(integrationsEnabled({ GARCILOGA_INTEGRATIONS_ENABLED: "1", GARCILOGA_TALENT_CORE_ENABLED: "1" }), false);
  assert.equal(integrationsEnabled({ GARCILOGA_INTEGRATIONS_ENABLED: "1", GARCILOGA_TALENT_CORE_ENABLED: "1", GARCILOGA_INTEGRATIONS_KEY: KEY }), true);
});

test("secrets round-trip with AES-GCM and reject tampering or a wrong key", () => {
  const s = seal("pat-na1-secret", KEY);
  assert.notEqual(s, "pat-na1-secret"); assert.equal(unseal(s, KEY), "pat-na1-secret");
  assert.throws(() => unseal(s, "x".repeat(40)));
  assert.throws(() => unseal(s.slice(0, -2) + "AA", KEY));
  assert.throws(() => seal("x", "short"), /INTEGRATIONS_KEY_MISSING/);
});

test("webhook signatures verify, expire and detect body changes", () => {
  const t = 1_800_000_000, body = '{"a":1}', h = webhookSignature("whsec_x", t, body);
  assert.equal(verifyWebhookSignature("whsec_x", h, body, t * 1000), true);
  assert.equal(verifyWebhookSignature("whsec_x", h, '{"a":2}', t * 1000), false);
  assert.equal(verifyWebhookSignature("whsec_x", h, body, (t + 301) * 1000), false);
  assert.equal(verifyWebhookSignature("otro", h, body, t * 1000), false);
});

test("private and reserved addresses are blocked", () => {
  for (const ip of ["10.0.0.1", "127.0.0.1", "169.254.169.254", "172.16.5.4", "192.168.1.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.1.1.1"]) assert.equal(privateAddress(ip), true, ip);
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.equal(privateAddress(ip), false, ip);
  assert.ok(publicHttpsUrl("https://hr.acme.mx/hook"));
  for (const u of ["http://hr.acme.mx", "https://u:p@hr.acme.mx", "https://hr.acme.mx:8443/", "https://localhost/", "https://10.0.0.1/", "https://intranet.local/"]) assert.equal(publicHttpsUrl(u), null, u);
});

test("SCIM: filters, user parsing (Okta and Entra shapes), patch ops and resource shape", () => {
  assert.deepEqual(scimFilter('userName eq "Ana@Acme.mx"'), { field: "user_name", value: "ana@acme.mx" });
  assert.deepEqual(scimFilter('externalId eq "00u1"'), { field: "external_id", value: "00u1" });
  assert.equal(scimFilter("displayName co \"a\""), undefined); assert.equal(scimFilter(null), null);
  assert.deepEqual(parseScimUser({ userName: "Ana@acme.mx", name: { givenName: "Ana", familyName: "Ruiz" }, active: true }), { userName: "ana@acme.mx", externalId: null, displayName: "Ana Ruiz", active: true });
  assert.equal(parseScimUser({ userName: "ana.ruiz", emails: [{ value: "ana@acme.mx", primary: true }], active: "False" }).active, false);
  assert.equal(parseScimUser({ userName: "sin-correo" }), null);
  const cur = { userName: "ana@acme.mx", externalId: null, displayName: "Ana", active: true };
  assert.equal(applyScimPatch(cur, { Operations: [{ op: "Replace", path: "active", value: "False" }] }).active, false);
  assert.equal(applyScimPatch(cur, { Operations: [{ op: "replace", value: { active: false, displayName: "Ana R" } }] }).displayName, "Ana R");
  assert.equal(applyScimPatch(cur, { Operations: [{ op: "move" }] }), null);
  const u = scimUser({ id: "i", user_name: "ana@acme.mx", external_id: null, display_name: null, active: true, created_at: "c", updated_at: "u" }, "https://app/api/scim/v2");
  assert.equal(u.meta.location, "https://app/api/scim/v2/Users/i"); assert.equal(u.emails[0].value, "ana@acme.mx");
});

test("ICS busy blocks: UTC, TZID, all-day, transparent/cancelled skipped, weekly rule with EXDATE, no titles", () => {
  const from = Date.parse("2026-11-02T00:00:00Z");
  const ics = ["BEGIN:VCALENDAR",
    "BEGIN:VEVENT", "SUMMARY:Secreto", "DTSTART:20261103T150000Z", "DTEND:20261103T160000Z", "END:VEVENT",
    "BEGIN:VEVENT", "DTSTART;TZID=America/Mexico_City:20261104T090000", "DTEND;TZID=America/Mexico_City:20261104T100000", "END:VEVENT",
    "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20261106", "DTEND;VALUE=DATE:20261107", "END:VEVENT",
    "BEGIN:VEVENT", "DTSTART:20261105T100000Z", "DTEND:20261105T110000Z", "TRANSP:TRANSPARENT", "END:VEVENT",
    "BEGIN:VEVENT", "DTSTART:20261105T120000Z", "DTEND:20261105T130000Z", "STATUS:CANCELLED", "END:VEVENT",
    "BEGIN:VEVENT", "DTSTART:20261102T170000Z", "DTEND:20261102T173000Z", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4", "EXDATE:20261104T170000Z", "END:VEVENT",
    "END:VCALENDAR"].join("\r\n");
  const b = icsBusy(ics, from, 30);
  assert.ok(b.some(x => x.s === "2026-11-03T15:00:00.000Z"));
  assert.ok(b.some(x => x.s === "2026-11-04T15:00:00.000Z"), "TZID converted (UTC-6)");
  assert.ok(b.some(x => x.s.startsWith("2026-11-06") && Date.parse(x.e) - Date.parse(x.s) === 86400000));
  assert.ok(!b.some(x => x.s.startsWith("2026-11-05")));
  const weekly = b.filter(x => x.s.endsWith("T17:00:00.000Z")).map(x => x.s.slice(0, 10));
  assert.deepEqual(weekly, ["2026-11-02", "2026-11-09", "2026-11-11"]);
  assert.ok(!JSON.stringify(b).includes("Secreto"));
});

test("SSO domain extraction", () => {
  assert.equal(domainOf("ana@Acme.MX"), "acme.mx"); assert.equal(domainOf("nope"), null);
});

test("routes are wired fail-closed", () => {
  const scim = readFileSync("app/api/scim/v2/[...path]/route.ts", "utf8");
  assert.match(scim, /if\(!integrationsEnabled\(\)\)return new Response\(null,\{status:404\}\)/);
  assert.match(scim, /authenticate_scim_token/);
  assert.match(readFileSync("app/api/auth/sso/route.ts", "utf8"), /if\(!ssoEnabled\(\)\)return/);
  assert.match(readFileSync("app/api/auth/sso/route.ts", "utf8"), /sso_available/);
  const server = readFileSync("lib/integrations-server.ts", "utf8");
  assert.match(server, /redirect:'manual'/); assert.match(server, /privateAddress\(a\.address\)/);
  assert.match(server, /x\.config\.deprovision===true&&seen\.size>0/);
  const sql = readFileSync("supabase/migrations/20261026110000_rv3_integrations.sql", "utf8");
  assert.match(sql, /m\.member_kind='partner'/);
  assert.match(sql, /'integrations\.sync',360,30,200,false\),\('calendar\.import',60,20,200,false\)/);
});
