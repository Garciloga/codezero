import test from "node:test";
import assert from "node:assert/strict";
import { calculateNetLeave, allocateFifo, balanceByBucket, projectAccruals, projectAvailableAt, mxStatutoryDays, assertJurisdictionSettings } from "../lib/leave/engine.ts";
const settings = { tracking_unit: "DAYS", standard_hours_per_day: 8, count_calendar_days_instead_of_workdays: false, exclude_public_holidays: true, exclude_weekly_rest_days: true, allow_half_days: true, allow_hourly_requests: true };
const shift = (date, hours=8) => ({ id: date, startUtc: date+"T09:00:00Z", endUtc: date+"T"+String(9+hours).padStart(2,"0")+":00:00Z" });

test("Net leave excludes employee's unscheduled rest days and statutory holidays", () => {
  const v = calculateNetLeave({ startDate:"2026-11-13", endDate:"2026-11-17",timezone:"UTC",
    shifts:[shift("2026-11-13"),shift("2026-11-16"),shift("2026-11-17")],
    holidays:[{date:"2026-11-16"}],settings });
  assert.equal(v.calendarDays,5); assert.equal(v.netUnits,2);
  assert.deepEqual(v.excluded,[{date:"2026-11-14",reason:"WEEKLY_REST_DAY"},{date:"2026-11-15",reason:"WEEKLY_REST_DAY"},{date:"2026-11-16",reason:"PUBLIC_HOLIDAY"}]);
});
test("Half day on an irregular shift deducts exact proportion; hours count actual scheduled duration", () => {
  const i={startDate:"2026-11-06",endDate:"2026-11-06", timezone:"UTC",shifts:[shift("2026-11-06",6)],holidays:[],settings};
  assert.equal(calculateNetLeave({...i,startDayPortion:"HALF_DAY_AM"}).netUnits,0.5);
  assert.equal(calculateNetLeave({...i,startDayPortion:"HOURLY",requestedHoursPerDay:2}).netUnits,0.3333);
  assert.equal(calculateNetLeave({...i,settings:{...settings,tracking_unit:"HOURS"},startDayPortion:"HOURLY",requestedHoursPerDay:2}).netUnits,2);
});
test("FIFO consumes earliest expiry and puts non-expiring last", () => {
  const buckets=[{id:"non",effectiveFrom:"2026-01-01",expiresAt:null},{id:"soon",effectiveFrom:"2026-01-01",expiresAt:"2026-12-31"},{id:"late",effectiveFrom:"2026-01-01",expiresAt:"2027-12-31"}];
  const ledger=buckets.map((b,i)=>({bucketId:b.id,unitsDelta:[5,3,4][i],effectiveDate:"2026-01-01",transactionType:"ACCRUAL_GRANT"}));
  const result=allocateFifo(6,buckets,balanceByBucket(buckets,ledger,"2026-11-05"),"2026-11-05");
  assert.deepEqual(result.allocations.map(x=>[x.bucketId,x.units]),[["soon",3],["late",3]]);
  assert.equal(result.shortfall,0);
});
test("Pending holds decrease available balance without writing bucket counters", () => {
  const buckets=[{id:"b",effectiveFrom:"2026-01-01",expiresAt:null}];
  const lines=[{bucketId:"b",unitsDelta:12,effectiveDate:"2026-01-01",transactionType:"ACCRUAL_GRANT"},{bucketId:"b",unitsDelta:-4,effectiveDate:"2026-10-01",transactionType:"PENDING_HOLD"}];
  assert.equal([...balanceByBucket(buckets,lines,"2026-11-05").values()][0],80000);
});
test("Project future anniversary accrual without booking it today", () => {
  const projected=projectAccruals({from:"2026-11-05",through:"2027-04-15",hiredOn:"2026-02-01",jurisdiction:"MX_LFT",
    rule:{frequency:"ANNUAL_ANNIVERSARY",tenure_tiers:[{min_years:1,max_years:1,annual_entitlement:12}]}});
  assert.deepEqual(projected,[{effectiveDate:"2027-02-01",units:12,cycleLabel:"Projected 2027-02-01",expiresAt:null}]);
  const balance=projectAvailableAt({asOf:"2026-11-05",requestedStart:"2027-04-05",requiredUnits:7,buckets:[],ledger:[],projected});
  assert.equal(balance.availableUnits,12); assert.equal(balance.sufficient,true); assert.equal(balance.shortfall,0);
});
test("Mexican statutory tiers and Californian vested PTO safety", () => {
  assert.deepEqual([1,5,6,10,11,21].map(mxStatutoryDays),[12,20,22,22,24,28]);
  assert.throws(()=>assertJurisdictionSettings("US_CA","PERSONAL_PTO","2027-01-01",true),/CALIFORNIA/);
  assert.doesNotThrow(()=>assertJurisdictionSettings("US_CA","PERSONAL_PTO",null,true));
});
test("Rejects invalid date windows and hours larger than shift",()=>{
 assert.throws(()=>calculateNetLeave({startDate:"2026-02-30",endDate:"2026-03-01",timezone:"UTC",shifts:[],holidays:[],settings}),/INVALID_DATE/);
 assert.throws(()=>calculateNetLeave({startDate:"2026-11-06",endDate:"2026-11-06",timezone:"UTC",shifts:[shift("2026-11-06")],holidays:[],settings,startDayPortion:"HOURLY",requestedHoursPerDay:9}),/INVALID_REQUESTED_HOURS/);
});

test("Projected accruals expire before request date unless non-expiring",()=>{
 const common={from:"2026-11-05",through:"2028-04-01",hiredOn:"2026-01-15",jurisdiction:"US_FLSA",
   rule:{frequency:"ANNUAL_ANNIVERSARY",tenure_tiers:[
     {min_years:1,max_years:1,annual_entitlement:4},
     {min_years:2,max_years:2,annual_entitlement:4}]},
   expirationMonths:3};
 const grants=projectAccruals(common);
 assert.deepEqual(grants.map(x=>[x.effectiveDate,x.expiresAt]),[["2027-01-15","2027-04-15"],["2028-01-15","2028-04-15"]]);
 const p=projectAvailableAt({asOf:"2026-11-05",requestedStart:"2027-07-01",requiredUnits:1,buckets:[],ledger:[],projected:grants});
 assert.equal(p.availableUnits,0); assert.equal(p.sufficient,false);
 const ca=projectAccruals({...common,jurisdiction:"US_CA",neverExpire:true});
 assert.equal(ca[0].expiresAt,null);
});

test("Multiple working days requested by hours apply identical hourly quantity to every shift",()=>{
 const r=calculateNetLeave({startDate:"2026-11-06",endDate:"2026-11-07",timezone:"UTC",
   shifts:[shift("2026-11-06",6),shift("2026-11-07",8)],holidays:[],
   settings,startDayPortion:"HOURLY",requestedHoursPerDay:2});
 assert.deepEqual(r.workDates.map(x=>x.units),[0.3333,0.25]);
 assert.equal(r.netUnits,0.5833);
 const h=calculateNetLeave({startDate:"2026-11-06",endDate:"2026-11-07",timezone:"UTC",
   shifts:[shift("2026-11-06",6),shift("2026-11-07",8)],holidays:[],
   settings:{...settings,tracking_unit:"HOURS"},startDayPortion:"HOURLY",requestedHoursPerDay:2});
 assert.equal(h.netUnits,4);
});
