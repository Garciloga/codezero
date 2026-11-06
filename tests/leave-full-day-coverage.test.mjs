import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isApprovedFullDayLeaveOnDate } from "../lib/time-tracking/leave-day-coverage.ts";

const date="2026-11-12";
const approved=(excluded_dates_breakdown=[])=>({
  start_day_portion:"FULL_DAY",end_day_portion:"FULL_DAY",
  requested_hours_per_day:null,excluded_dates_breakdown,
});

test("an approved full-day absence suppresses proactive shift no-show",()=>{
  assert.equal(isApprovedFullDayLeaveOnDate([approved()],date),true);
  assert.equal(isApprovedFullDayLeaveOnDate([],date),false);
});
test("a partial or hourly leave must retain scheduled attendance",()=>{
  assert.equal(isApprovedFullDayLeaveOnDate([{...approved(),start_day_portion:"HALF_DAY_AM"}],date),false);
  assert.equal(isApprovedFullDayLeaveOnDate([{...approved(),requested_hours_per_day:2}],date),false);
});
test("an excluded holiday or rest day is not an approved workday absence",()=>{
  assert.equal(isApprovedFullDayLeaveOnDate([approved([{date}])],date),false);
  assert.equal(isApprovedFullDayLeaveOnDate([approved([{date:"2026-11-13"}])],date),true);
});
test("a second valid grant can cover a date excluded from a different grant",()=>{
  assert.equal(isApprovedFullDayLeaveOnDate([approved([{date}]),approved()],date),true);
});
test("corrupted exclusion records fail closed without guessing attendance coverage",()=>{
  assert.throws(()=>isApprovedFullDayLeaveOnDate([approved({date})],date),/LEAVE_EXCLUDED_DATES_INVALID/);
  assert.throws(()=>isApprovedFullDayLeaveOnDate([approved([null])],date),/LEAVE_EXCLUDED_DATES_INVALID/);
});
test("checking attendance coverage does not mutate the approved leave evidence",()=>{
  const original=approved([{date:"2026-11-13"}]);
  const frozen=structuredClone(original);
  assert.equal(isApprovedFullDayLeaveOnDate([original],date),true);
  assert.deepEqual(original,frozen);
});
test("shift-status integration is scoped to tenant and local start date",()=>{
  const server=readFileSync(new URL("../lib/time-tracking/leave-coverage-server.ts",import.meta.url),"utf8");
  const route=readFileSync(new URL("../app/api/v1/employees/[id]/shift-status/route.ts",import.meta.url),"utf8");
  assert.match(server,/\.eq\("tenant_id",org\)\.eq\("employee_id",employeeId\)\.eq\("status","APPROVED"\)/);
  assert.match(route,/const shiftLocalDate = localParts\(Date\.parse\(shift\.startUtc\),ctx\.timezone\)\.date/);
  assert.match(route,/attendanceShift = approvedFullDayLeave \? null : attendanceWindowForPartialLeave/);
  assert.match(route,/LEAVE_COVERAGE_UNAVAILABLE/);
});
