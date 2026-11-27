import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isAccessLossError, sanitizeRecoveryPunches, validRecoveryDecision, MAX_RECOVERY_PUNCHES } from "../lib/time-tracking/offline-recovery.mjs";

const NOW = Date.parse("2026-11-27T17:00:00Z");
const punch = (n, extra = {}) => ({ clientPunchId: `0000000${n}-aaaa-4bbb-8ccc-dddddddddddd`, type: "CLOCK_IN", recordedAtUtc: `2026-11-26T1${n}:00:00Z`, ...extra });

test("keeps only known fields, drops presence tokens and device ids, and sorts canonically", () => {
  const r = sanitizeRecoveryPunches([
    punch(5, { type: "CLOCK_OUT", presenceToken: "secret", deviceBootId: "web-x", monotonicUptimeMs: 4 }),
    punch(1, { geo: { lat: 19.4326077, lng: -99.1332081, accuracyMeters: 12.6 }, ianaTimezone: "America/Mexico_City", timezoneOffsetMinutes: -360 }),
  ], NOW);
  assert.equal(r.ok, true);
  assert.deepEqual(r.punches.map(p => p.type), ["CLOCK_IN", "CLOCK_OUT"]);
  assert.equal(r.firstRecordedAt, "2026-11-26T11:00:00.000Z");
  assert.equal(r.lastRecordedAt, "2026-11-26T15:00:00.000Z");
  assert.deepEqual(r.punches[0].geo, { lat: 19.432608, lng: -99.133208, accuracyMeters: 13 });
  assert.doesNotMatch(r.canonical, /secret|web-x|monotonic/);
});

test("the same queue in a different order produces the same canonical payload", () => {
  const a = sanitizeRecoveryPunches([punch(1), punch(2, { type: "CLOCK_OUT" })], NOW);
  const b = sanitizeRecoveryPunches([punch(2, { type: "CLOCK_OUT" }), punch(1)], NOW);
  assert.equal(a.canonical, b.canonical);
});

test("rejects empty, oversized, duplicated, future, stale and malformed queues", () => {
  assert.equal(sanitizeRecoveryPunches([], NOW).error, "EMPTY_QUEUE");
  assert.equal(sanitizeRecoveryPunches(Array.from({ length: MAX_RECOVERY_PUNCHES + 1 }, () => punch(1)), NOW).error, "TOO_MANY_PUNCHES");
  assert.equal(sanitizeRecoveryPunches([punch(1), punch(1)], NOW).error, "DUPLICATE_PUNCH_ID");
  assert.equal(sanitizeRecoveryPunches([punch(1, { recordedAtUtc: "2026-11-28T00:00:00Z" })], NOW).error, "INVALID_RECORDED_AT");
  assert.equal(sanitizeRecoveryPunches([punch(1, { recordedAtUtc: "2026-09-01T00:00:00Z" })], NOW).error, "INVALID_RECORDED_AT");
  assert.equal(sanitizeRecoveryPunches([punch(1, { type: "DELETE" })], NOW).error, "INVALID_TYPE");
  assert.equal(sanitizeRecoveryPunches([punch(1, { type: "BREAK_START" })], NOW).error, "BREAK_KIND_REQUIRED");
  assert.equal(sanitizeRecoveryPunches([punch(1, { geo: { lat: 200, lng: 0 } })], NOW).error, "INVALID_GEO");
  assert.equal(sanitizeRecoveryPunches([punch(1, { clientPunchId: "x" })], NOW).error, "INVALID_PUNCH_ID");
  assert.equal(sanitizeRecoveryPunches([punch(1, { ianaTimezone: "<script>" })], NOW).error, "INVALID_TIMEZONE");
  const bad = sanitizeRecoveryPunches([punch(1), punch(2, { type: "NOPE" })], NOW);
  assert.equal(bad.index, 1);
});

test("HR decisions require a known outcome and a real reason", () => {
  assert.equal(validRecoveryDecision("RESOLVED", "Revisado en finiquito"), null);
  assert.equal(validRecoveryDecision("DISMISSED", "   ok   "), "COMMENT_REQUIRED");
  assert.equal(validRecoveryDecision("APPROVE", "Revisado en finiquito"), "INVALID_DECISION");
  assert.equal(validRecoveryDecision("RESOLVED", "x".repeat(1001)), "COMMENT_REQUIRED");
});

test("only access-loss errors route the device to supervised recovery", () => {
  assert.equal(isAccessLossError("EMPLOYEE_INACTIVE"), true);
  assert.equal(isAccessLossError("MODULE_NOT_AVAILABLE"), true);
  assert.equal(isAccessLossError("RATE_LIMITED"), false);
});

test("routes keep identity server-side, never create punches and limit decisions to admins", () => {
  const submit = readFileSync(new URL("../app/api/v1/punches/offline-recovery/route.ts", import.meta.url), "utf8");
  const review = readFileSync(new URL("../app/api/v1/punches/offline-recovery/[id]/review/route.ts", import.meta.url), "utf8");
  const page = readFileSync(new URL("../app/offline/recuperar-marcas/page.tsx", import.meta.url), "utf8");
  const device = readFileSync(new URL("../app/offline/recuperar-marcas/recovery-device.tsx", import.meta.url), "utf8");
  assert.match(submit, /isTrustedBrowserRequest/);
  assert.match(submit, /p_user: user\.id/);
  assert.match(submit, /p_expected_employee: body\.expectedEmployeeId/);
  assert.match(submit, /need: "admin"/);
  assert.doesNotMatch(submit + review, /tt_time_punches_raw|tt_work_sessions/);
  assert.match(review, /need: "admin"/);
  assert.match(page, /redirect\("\/login/);
  assert.doesNotMatch(page, /asistenciaContext/);
  // The device clears only the marks the server acknowledged.
  assert.match(device, /filter\(p => !sent\.has/);
});
