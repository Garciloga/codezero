import test from "node:test";
import assert from "node:assert/strict";
import { completedLeaveYears, planPolicyGrants, yearlyEntitlement } from "../lib/leave/custom-accrual.ts";

const policy=(extra={})=>({
  category:"VACATION_STATUTORY",jurisdictionCode:"MX_LFT",
  isPaid:true,unit:"DAYS",standardHoursPerDay:8,
  frequency:"ANNUAL_ANNIVERSARY",
  tenureTiers:[{min_years:1,max_years:5,annual_entitlement:20},
    {min_years:6,max_years:100,annual_entitlement:60}],
  neverExpire:false,expiryMonths:18,waitingDays:0,
  accrueDuringWaiting:true,prorateFirstYear:false,...extra
});
const plan=(config,more={})=>planPolicyGrants({
  hiredOn:"2025-11-08",effectiveFrom:"2025-11-08",effectiveTo:null,
  asOf:"2026-11-08",backfillDays:30,policy:config,...more
});

test("Mexico employer may credit 20 days where legal minimum is 12; not expire statutory leave",()=>{
  const result=plan(policy());
  assert.equal(result.length,1);
  assert.deepEqual(result[0],{
    date:"2026-11-08",cycle:"MX-ANV-2026-11-08-Y1",
    units:20,expiresAt:null,mxAnniversary:true
  });
});
test("minimum Mexico vacation cannot fall below floor even when tiers are underfunded",()=>{
  const p=policy({tenureTiers:[{min_years:1,max_years:100,annual_entitlement:5}]});
  assert.equal(yearlyEntitlement(p,1),12);
  assert.equal(yearlyEntitlement(p,6),22);
});
test("monthly 24 PTO days grants exactly 2 per month and expires as configured",()=>{
  const p=policy({category:"PERSONAL_PTO",jurisdictionCode:"OTHER",
    frequency:"MONTHLY",tenureTiers:[{min_years:0,max_years:100,annual_entitlement:24}],
    expiryMonths:6});
  const result=plan(p,{hiredOn:"2026-01-10",effectiveFrom:"2026-01-10",
    asOf:"2026-04-10",backfillDays:45});
  assert.deepEqual(result.map(x=>x.date),["2026-03-01","2026-04-01"]);
  assert.deepEqual(result.map(x=>x.units),[2,2]);
  assert.equal(result[0].expiresAt,"2026-09-01");
});
test("California paid personal PTO cannot expire",()=>{
  const p=policy({category:"PERSONAL_PTO",jurisdictionCode:"US_CA",
    frequency:"MONTHLY",tenureTiers:[{min_years:0,max_years:100,annual_entitlement:12}]});
  assert.equal(plan(p,{hiredOn:"2026-01-01",effectiveFrom:"2026-01-01",
    asOf:"2026-02-01",backfillDays:30})[0]?.expiresAt,null);
});
test("anniversary for February 29 hiring occurs February 28 next year",()=>{
  assert.equal(completedLeaveYears("2024-02-29","2025-02-28"),1);
  const result=plan(policy(),{hiredOn:"2024-02-29",effectiveFrom:"2024-02-29",
    asOf:"2025-02-28",backfillDays:30});
  assert.equal(result[0]?.date,"2025-02-28");
});
test("policy only credits within assignment effective dates",()=>{
  assert.deepEqual(plan(policy(),{effectiveFrom:"2026-11-09"}),[]);
  assert.deepEqual(plan(policy(),{effectiveTo:"2026-11-07"}),[]);
});
test("semi monthly and biweekly grants are stable across reruns",()=>{
  const p=policy({category:"PERSONAL_PTO",jurisdictionCode:"OTHER",
    frequency:"SEMI_MONTHLY",tenureTiers:[{min_years:0,max_years:100,annual_entitlement:24}]});
  const args={hiredOn:"2026-01-01",effectiveFrom:"2026-01-01",asOf:"2026-03-16",backfillDays:16};
  const once=plan(p,args), twice=plan(p,args);
  assert.deepEqual(once,twice);assert.deepEqual(once.map(x=>x.date),["2026-03-01","2026-03-16"]);
  assert.deepEqual(once.map(x=>x.units),[1,1]);
});
test("calendar Jan 1 first year proration respects hire date",()=>{
  const p=policy({category:"PERSONAL_PTO",jurisdictionCode:"OTHER",
    frequency:"ANNUAL_CALENDAR_JAN1",prorateFirstYear:true,
    tenureTiers:[{min_years:0,max_years:100,annual_entitlement:24}]});
  const result=plan(p,{hiredOn:"2026-07-01",effectiveFrom:"2026-07-01",asOf:"2027-01-01",backfillDays:10});
  assert.equal(result.length,1);
  assert.ok(result[0].units>12 && result[0].units<13);
});
test("waiting rule stops credits during non-accrual probation period",()=>{
  const p=policy({category:"PERSONAL_PTO",jurisdictionCode:"OTHER",
    frequency:"MONTHLY",waitingDays:70,accrueDuringWaiting:false,
    tenureTiers:[{min_years:0,max_years:100,annual_entitlement:12}]});
  assert.deepEqual(plan(p,{hiredOn:"2026-01-01",effectiveFrom:"2026-01-01",
    asOf:"2026-03-01",backfillDays:60}),[]);
});
test("hourly-worked grants require certified records and are not simulated",()=>{
  assert.throws(()=>plan(policy({frequency:"HOURLY_WORKED"})),/HOURS_WORKED/);
});
