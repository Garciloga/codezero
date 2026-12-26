import test from "node:test";
import assert from "node:assert/strict";
import { formDefaults, policyFromForm, mxMandatoryHolidays } from "../lib/time-tracking/policy-form.ts";
import { MX_LFT_POLICY, US_FLSA_POLICY } from "../lib/time-tracking/policy.ts";
import { localToUtc } from "../lib/time-tracking/time.ts";

test("el formulario reproduce el preset sin cambios y produce una política válida", () => {
  for (const [k, p] of [["MX_LFT", MX_LFT_POLICY], ["US_FLSA", US_FLSA_POLICY]]) {
    const r = policyFromForm(k, formDefaults(p));
    assert.deepEqual(r.errors, [], k);
    assert.equal(r.policy.overtime.regime, p.overtime.regime);
    assert.equal(r.policy.gracePeriod.gracePeriodMins, p.gracePeriod.gracePeriodMins);
    assert.equal(r.policy.breakMeal.types.some(t => t.kind === "UNPAID_MEAL"), true);
  }
});

test("cambios del formulario, JSON avanzado y errores de validación", () => {
  const f = { ...formDefaults(MX_LFT_POLICY), gracePeriodMins: "5", mealAutoDeduct: "on", restHours: "11", restAction: "BLOCK", sundayPremiumPct: "30", compEnabled: "on", compFactor: "1.5", compMaxMinutes: "2400" };
  const r = policyFromForm("MX_LFT", f, '{"overtime":{"unapprovedBehavior":"PAY_AND_WARN"}}');
  assert.deepEqual(r.errors, []);
  assert.equal(r.policy.gracePeriod.gracePeriodMins, 5); assert.equal(r.policy.gracePeriod.minorTardinessMins, 6);
  assert.equal(r.policy.breakMeal.types[0].autoDeductIfMissing, true); assert.equal(r.policy.restPeriod.action, "BLOCK");
  assert.equal(r.policy.shiftDifferential.sundayPremiumPct, 30); assert.equal(r.policy.compTimeBank.conversionFactor, 1.5);
  assert.equal(r.policy.overtime.unapprovedBehavior, "PAY_AND_WARN");
  assert.deepEqual(policyFromForm("MX_LFT", f, "{oops").errors, ["advanced:JSON_INVALID"]);
  assert.deepEqual(policyFromForm("MX_LFT", f, '{"hack":{}}').errors, ["advanced.hack:UNKNOWN_GROUP"]);
  assert.ok(policyFromForm("MX_LFT", { ...f, mealMin: "90", mealMax: "30" }).errors.includes("breakMeal.types[0].maxMinutes:LT_MIN"));
  assert.ok(policyFromForm("MX_LFT", { ...f, workDays: "1,9" }).errors.includes("workSchedule.workDays:DAYS"));
  assert.deepEqual(policyFromForm("NOPE", f).errors, ["preset:ENUM"]);
});

test("festivos obligatorios LFT art. 74", () => {
  assert.deepEqual(mxMandatoryHolidays(2026).map(h => h.date), ["2026-01-01", "2026-02-02", "2026-03-16", "2026-05-01", "2026-09-16", "2026-11-16", "2026-12-25"]);
  assert.deepEqual(mxMandatoryHolidays(2027).map(h => h.date).slice(1, 3), ["2027-02-01", "2027-03-15"]);
});

test("hora local → UTC respeta zona y horario de verano", () => {
  assert.equal(localToUtc("2026-11-09", "09:00", "America/Mexico_City"), "2026-11-09T15:00:00.000Z");
  assert.equal(localToUtc("2026-07-01", "09:00", "America/New_York"), "2026-07-01T13:00:00.000Z");
  assert.equal(localToUtc("2026-12-01", "09:00", "America/New_York"), "2026-12-01T14:00:00.000Z");
  assert.equal(localToUtc("2026-11-09", "09:00", "Asia/Kathmandu"), "2026-11-09T03:15:00.000Z");
});
