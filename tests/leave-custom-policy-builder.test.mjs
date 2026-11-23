import test from "node:test";
import assert from "node:assert/strict";
import { validateCustomLeavePolicy } from "../lib/leave/policy-customization.ts";
import {ABSENCE_PRESETS,ABSENCE_PRESET_GROUPS,findAbsencePreset} from "../lib/leave/absence-presets.ts";
import { MX_LFT_POLICY } from "../lib/time-tracking/policy.ts";
import { formDefaults, policyFromForm } from "../lib/time-tracking/policy-form.ts";

const statutory = [
  [1,1,12],[2,2,14],[3,3,16],[4,4,18],[5,5,20],[6,10,22],
  [11,15,24],[16,20,26],[21,25,28],[26,30,30],
].map(([min_years,max_years,annual_entitlement]) =>
  ({min_years,max_years,annual_entitlement}));

function fixture(overrides={}) {
  return {
    category: "VACATION_STATUTORY", jurisdictionCode: "MX_LFT", isPaid: true,
    policyConfig: {
      editor_version: 2,
      unit_settings: {tracking_unit:"DAYS",standard_hours_per_day:8,
        allow_half_days:true,allow_hourly_requests:true,
        count_calendar_days_instead_of_workdays:false,
        exclude_public_holidays:true,exclude_weekly_rest_days:true},
      accrual_and_tenure: {frequency:"ANNUAL_ANNIVERSARY",
        tenure_tiers:statutory.map(x=>({...x})),waiting_period_days_from_hire:0,
        prorate_first_year:true,accrue_during_waiting_period:true},
      carryover_and_expiration: {allow_carryover:true,
        max_carryover_units:30,expire_statutory_after_months:18,
        never_expire_accrued_balance:false,allow_negative_balance:false,max_negative_units:0},
      request_constraints: {min_advance_notice_days:7,
        min_advance_notice_for_long_leave_days:15,long_leave_threshold_days:5,
        min_consecutive_days_per_request:1,max_consecutive_days_per_request:30,
        require_attachment:false,blackout_periods:[]},
      team_coverage_and_approvals:{max_concurrent_absent_pct_in_dept:20,
        max_concurrent_absent_same_role:2,auto_escalate_after_hours:48,
        approval_chain:["DIRECT_MANAGER","HR_ADMIN_IF_LONG_LEAVE"],
        require_delegate_assignment_for_managers:false},
      payroll_and_compliance:{block_clock_in_during_leave:true}
    },
    ...overrides,
  };
}

test("company may exceed Mexican statutory entitlements", () => {
  const p=fixture(); p.policyConfig.accrual_and_tenure.tenure_tiers[0].annual_entitlement=20;
  assert.deepEqual(validateCustomLeavePolicy(p),[]);
});
test("cannot set vacations below the Mexican statutory minimum", () => {
  const p=fixture(); p.policyConfig.accrual_and_tenure.tenure_tiers[0].annual_entitlement=5;
  assert.match(validateCustomLeavePolicy(p).join(" "),/BELOW_MX_LFT/);
});
test("Mexican vacation minimum is converted when tracked in hours", () => {
  const p=fixture();
  p.policyConfig.unit_settings.tracking_unit="HOURS";
  assert.match(validateCustomLeavePolicy(p).join(" "),/BELOW_MX_LFT/);
  for(const tier of p.policyConfig.accrual_and_tenure.tenure_tiers) tier.annual_entitlement*=8;
  assert.deepEqual(validateCustomLeavePolicy(p),[]);
});
test("Mexico statutory vacation cannot switch to a calendar year rule that under-credits anniversaries",()=> {
  const p=fixture();
  p.policyConfig.accrual_and_tenure.frequency="ANNUAL_CALENDAR_JAN1";
  assert.match(validateCustomLeavePolicy(p).join(" "),/MX_LFT_ANNIVERSARY_REQUIRED/);
});
test("California paid PTO must not expire", () => {
  const p=fixture({category:"PERSONAL_PTO",jurisdictionCode:"US_CA"});
  assert.match(validateCustomLeavePolicy(p).join(" "),/CA_NO_EXPIRY_REQUIRED/);
  p.policyConfig.carryover_and_expiration.never_expire_accrued_balance=true;
  assert.deepEqual(validateCustomLeavePolicy(p),[]);
});
test("blackout windows and overlapping seniority ranges rejected", () => {
  const p=fixture();
  p.policyConfig.request_constraints.blackout_periods=[
    {start_date:"2026-12-31",end_date:"2026-12-01"}];
  assert.match(validateCustomLeavePolicy(p).join(" "),/blackout_periods/);
  p.policyConfig.request_constraints.blackout_periods=[];
  p.policyConfig.accrual_and_tenure.tenure_tiers[1].min_years=1;
  assert.match(validateCustomLeavePolicy(p).join(" "),/tenure_tiers/);
});
test("Time Tracking keeps presets but permits custom overtime thresholds and benefits", () => {
  const f={...formDefaults(MX_LFT_POLICY), overtimeRegime:"CUSTOM",
    dailyOvertimeAfter:"420",weeklyOvertimeAfter:"2400",
    maxDayMins:"450",maxNightMins:"420",maxMixedMins:"450",
    earlyDepartureGraceMins:"12",lateClockOutLimitMins:"60"};
  const result=policyFromForm("MX_LFT",f);
  assert.deepEqual(result.errors,[]);
  assert.equal(result.policy?.overtime.regime,"CUSTOM");
  assert.equal(result.policy?.overtime.dailyThresholdMinutes,420);
  assert.equal(result.policy?.overtime.weeklyThresholdMinutes,2400);
  assert.equal(result.policy?.workSchedule.maxDailyMinutes.DAY,450);
  assert.equal(result.policy?.gracePeriod.earlyDepartureGraceMins,12);
  assert.equal(result.policy?.punchWindow.lateClockOutLimitMins,60);
});


test("fifteen curated absence types have unique identifiers, supported categories and safe starting rules",()=>{
 const validCategories=new Set([
  "VACATION_STATUTORY","PERSONAL_PTO","SICK_LEAVE_COMPANY","SICK_LEAVE_SOCIAL_SECURITY",
  "MATERNITY_PATERNITY","BEREAVEMENT","UNPAID_LEAVE","JURY_DUTY_CIVIC"
 ]);
 assert.equal(ABSENCE_PRESETS.length,15);
 assert.equal(new Set(ABSENCE_PRESETS.map(p=>p.id)).size,ABSENCE_PRESETS.length);
 assert.deepEqual([...new Set(ABSENCE_PRESETS.map(p=>p.group))],ABSENCE_PRESET_GROUPS);
 for(const type of ABSENCE_PRESETS){
  assert.ok(validCategories.has(type.category),type.id);
  assert.equal(type.frequency==="NONE_UNLIMITED"||type.frequency==="ANNUAL_ANNIVERSARY",true);
  assert.equal(findAbsencePreset(type.id),type);
  if(type.category==="UNPAID_LEAVE")assert.equal(type.paidByDefault,false);
 }
 assert.equal(findAbsencePreset("unknown"),undefined);
});

test("preset identity is validated by the same server-side policy builder as custom leave",()=>{
 const p=fixture({category:"SICK_LEAVE_COMPANY"});
 p.policyConfig.accrual_and_tenure.frequency="NONE_UNLIMITED";
 p.policyConfig.accrual_and_tenure.tenure_tiers=[];
 p.policyConfig.absence_type={key:"cita_medica",origin:"PRESET",name:"Cita médica"};
 assert.deepEqual(validateCustomLeavePolicy(p),[]);
 p.policyConfig.absence_type.key="vacaciones";
 assert.match(validateCustomLeavePolicy(p).join(" "),/PRESET_CATEGORY_MISMATCH/);
 p.policyConfig.absence_type={key:"personal",origin:"CUSTOM",name:"Permiso específico"};
 assert.match(validateCustomLeavePolicy(p).join(" "),/INVALID_CUSTOM_KEY/);
 p.policyConfig.absence_type={key:"custom",origin:"CUSTOM",name:"Permiso específico"};
 assert.deepEqual(validateCustomLeavePolicy(p),[]);
 p.policyConfig.absence_type.name="  ";
 assert.match(validateCustomLeavePolicy(p).join(" "),/absence_type.name:INVALID/);
});
