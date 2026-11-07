import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mexicanLaborLimits, effectiveMexicanPolicy, safeCsv } from "../lib/time-tracking/mx-compliance.ts";
import { MX_LFT_POLICY, US_FLSA_POLICY } from "../lib/time-tracking/policy.ts";

test("DOF 01/05/2026: topes semanales ordinarios y extraordinarios cambian por año", () => {
  const ordinary = [48,46,44,42,40], extra = [9,9,10,11,12];
  for (const [i,year] of [2026,2027,2028,2029,2030].entries()) {
    const l = mexicanLaborLimits(year+"-07-01");
    assert.equal(l.ordinaryWeeklyMinutes, ordinary[i]*60);
    assert.equal(l.doubleOvertimeWeeklyMinutes, extra[i]*60);
    assert.equal(l.overtimeDailyMinutes, 240);
    assert.equal(l.overtimeDaysPerWeek, 4);
  }
  assert.equal(mexicanLaborLimits("2026-04-30").overtimeDailyMinutes,180);
  assert.equal(mexicanLaborLimits("2036-05-01").ordinaryWeeklyMinutes,2400);
  assert.equal(mexicanLaborLimits("2036-05-01").doubleOvertimeWeeklyMinutes,720);
  assert.throws(()=> mexicanLaborLimits("2026-02-31"), /INVALID_LOCAL_DATE/);
});

test("El motor aplica política MX efectiva por fecha, sin alterar historial ni otros países", () => {
  const original = structuredClone(MX_LFT_POLICY);
  const prior = effectiveMexicanPolicy(original,"2026-04-30");
  assert.equal(prior.overtime.mxDoubleDailyCapMinutes,180);
  for (const [year,ordinary,extra] of [[2026,48,9],[2027,46,9],[2028,44,10],[2029,42,11],[2030,40,12]]) {
    const effective = effectiveMexicanPolicy(original,year+"-09-07");
    assert.equal(effective.overtime.weeklyThresholdMinutes,ordinary*60);
    assert.equal(effective.overtime.mxDoubleWeeklyCapMinutes,extra*60);
    assert.equal(effective.overtime.mxDoubleDailyCapMinutes,240);
    assert.equal(effective.overtime.mxDoubleMaxDaysPerWeek,4);
  }
  assert.deepEqual(original,MX_LFT_POLICY,"el original es inmutable");
  assert.equal(effectiveMexicanPolicy(US_FLSA_POLICY,"2030-09-07"),US_FLSA_POLICY);
  const strict = structuredClone(original);
  strict.overtime.mxDoubleWeeklyCapMinutes = 480;
  strict.workSchedule.targetWeeklyMinutes = 2100;
  const effective = effectiveMexicanPolicy(strict,"2030-07-01");
  assert.equal(effective.overtime.mxDoubleWeeklyCapMinutes,480,"conserva máximos más protectores");
  assert.equal(effective.workSchedule.targetWeeklyMinutes,2100);
});

test("CSV de inspección neutraliza fórmulas, comillas y filas maliciosas", () => {
  const csv = safeCsv([["col","dato"],["formula","=SUM(1,1)"],["+prefix","hola,\n\"mundo\""],["@link","-5"]]);
  assert.ok(csv.includes("'=SUM(1,1)"));
  assert.ok(csv.includes("'+prefix"));
  assert.ok(csv.includes("'@link"));
  assert.ok(csv.includes("'-5"));
  assert.ok(csv.includes('"hola,\n""mundo"""'));
});

test("Rutas de cumplimiento exigen autorización por organización y avisos con aceptación individual", () => {
  const route = readFileSync(new URL("../app/api/v1/attendance-compliance/route.ts",import.meta.url),"utf8");
  const db = readFileSync(new URL("../supabase/migrations/20261110100000_mx_attendance_compliance.sql",import.meta.url),"utf8");
  assert.match(route,/ttActor\(req, body\.organizationId/);
  assert.match(route,/need: action === "accept" \? "member" : "admin"/);
  assert.match(route,/employee\?\.user_id !== userId/);
  assert.match(route,/latest\.id !== body\.noticeId/);
  assert.match(route,/\.eq\("organization_id", org\)/);
  assert.match(route,/CSV_INTEGRITY_FAILED/);
  assert.match(route,/PDF_INTEGRITY_FAILED/);
  assert.match(db,/tt_mx_attendance_acknowledgements/);
  assert.match(db,/tt_mx_exports_immutable/);
  assert.match(db,/tt_mx_ack_immutable/);
  assert.match(db,/enable row level security/i);
  assert.match(db,/revoke all on/i);
  assert.doesNotMatch(db,/grant insert.*authenticated/i);
});
