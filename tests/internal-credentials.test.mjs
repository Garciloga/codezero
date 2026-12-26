import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { awardStatus, currentAwards, parseCredentialForm, summarize } from "../lib/internal-credentials.ts";

const sql = readFileSync("supabase/migrations/20261024150000_internal_credentials.sql", "utf8");
const now = Date.parse("2026-11-10T12:00:00Z");
const aw = (id, expires, extra = {}) => ({ id, credential_id: "c", user_id: "u", awarded_at: "2026-01-01T00:00:00Z", expires_at: expires, superseded_at: null, revoked_at: null, ...extra });

test("status: active, expiring within 30 days, expired, revoked, renewed", () => {
  assert.equal(awardStatus(aw("1", "2027-06-01T00:00:00Z"), now), "active");
  assert.equal(awardStatus(aw("1", "2026-11-30T00:00:00Z"), now), "expiring");
  assert.equal(awardStatus(aw("1", "2026-11-01T00:00:00Z"), now), "expired");
  assert.equal(awardStatus(aw("1", "2027-06-01T00:00:00Z", { revoked_at: "2026-11-01T00:00:00Z" }), now), "revoked");
  assert.equal(awardStatus(aw("1", "2027-06-01T00:00:00Z", { superseded_at: "2026-11-01T00:00:00Z" }), now), "superseded");
});

test("the latest award per credential and person is the current one; history is kept", () => {
  const list = [aw("old", "2026-11-01T00:00:00Z", { superseded_at: "2026-10-01T00:00:00Z" }), aw("new", "2027-10-01T00:00:00Z", { awarded_at: "2026-10-01T00:00:00Z" })];
  const [c] = currentAwards(list);
  assert.equal(c.current.id, "new"); assert.equal(c.history, 2);
  assert.equal(summarize(list, now).active, 1);
});

test("form validation", () => {
  assert.deepEqual(parseCredentialForm({ name: "Incidentes N1", description: "Atiende incidentes nivel 1", months: "12", activities: ["4", "4"] }).activities, [4]);
  assert.equal(parseCredentialForm({ name: "X", description: "corta", months: "0", activities: [] }), null);
});

test("SQL: no self-award, per-person permission, renew supersedes, reminders are idempotent", () => {
  assert.match(sql, /if p_actor=p_user then raise exception 'SELF_AWARD'/);
  assert.match(sql, /v\.can_manage\) then raise exception 'FORBIDDEN_TARGET'/);
  assert.match(sql, /credential_awards_one_current on public\.organization_credential_awards\(credential_id,user_id\) where revoked_at is null and superseded_at is null/);
  assert.ok(sql.indexOf("set superseded_at=now() where id=prev") < sql.indexOf("insert into public.organization_credential_awards(credential_id"));
  assert.match(sql, /':expiring30'/);
  assert.match(sql, /REASON_REQUIRED/);
  assert.match(sql, /'credentials\.reminders',1440/);
  assert.doesNotMatch(sql, /grant (insert|update|delete)[^;]*to authenticated/);
});

test("reminder job is registered in the shared runner", () => {
  assert.match(readFileSync("lib/ops.ts", "utf8"), /'credentials\.reminders':\[\]/);
  assert.match(readFileSync("lib/ops-server.ts", "utf8"), /rpc\('credential_expiry_reminders'\)/);
});
