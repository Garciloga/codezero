import test from "node:test";
import assert from "node:assert/strict";
import {checkPlannedLeaveRules} from "../lib/leave/policy-preflight.ts";

const policy={
 category:"VACATION_STATUTORY",
 startDate:"2026-12-01",endDate:"2026-12-05",today:"2026-11-05",
 netUnits:4,trackingUnit:"DAYS",standardHoursPerDay:8,
 hiredOn:"2023-01-01",waitingPeriodDays:180,
 constraints:{
  min_advance_notice_days:7,min_advance_notice_for_long_leave_days:15,
  long_leave_threshold_days:5,min_consecutive_days_per_request:1,
  max_consecutive_days_per_request:20,
  blackout_periods:[{start_date:"2026-12-15",end_date:"2026-12-24"}]
 }
};
test("Advance notice and blackout periods show blockers before submission",()=>{
 assert.deepEqual(checkPlannedLeaveRules(policy),[]);
 assert.ok(checkPlannedLeaveRules({...policy,startDate:"2026-11-08",endDate:"2026-11-09"}).includes("LEAVE_ADVANCE_NOTICE_REQUIRED"));
 assert.ok(checkPlannedLeaveRules({...policy,startDate:"2026-12-16",endDate:"2026-12-20"}).includes("LEAVE_BLACKOUT_PERIOD"));
});
test("Policy checks net units and tenure, protects no-hire employees",()=>{
 assert.ok(checkPlannedLeaveRules({...policy,netUnits:21}).includes("LEAVE_REQUEST_LENGTH_OUT_OF_POLICY"));
 assert.ok(checkPlannedLeaveRules({...policy,hiredOn:"2026-09-01"}).includes("LEAVE_WAITING_PERIOD_NOT_MET"));
 assert.ok(checkPlannedLeaveRules({...policy,hiredOn:null}).includes("LEAVE_WAITING_PERIOD_NOT_MET"));
});
test("Hourly tracking compares converted days and applies long notice",()=>{
 const inHours={...policy,trackingUnit:"HOURS",netUnits:48};
 assert.ok(checkPlannedLeaveRules({...inHours,startDate:"2026-11-15"}).includes("LEAVE_ADVANCE_NOTICE_REQUIRED"));
 assert.ok(!checkPlannedLeaveRules({...inHours,startDate:"2026-12-01"}).includes("LEAVE_ADVANCE_NOTICE_REQUIRED"));
});
test("Statutory or protected unexpected leave is never subject to planned PTO blackout",()=>{
 assert.deepEqual(checkPlannedLeaveRules({...policy,category:"SICK_LEAVE_SOCIAL_SECURITY",startDate:"2026-12-16"}),[]);
 assert.deepEqual(checkPlannedLeaveRules({...policy,category:"MATERNITY_PATERNITY",startDate:"2026-12-16"}),[]);
});
