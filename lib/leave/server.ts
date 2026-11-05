import "server-only";
import { randomUUID } from "node:crypto";
import type { TtActor } from "../time-tracking/server";
import { isUuid, loadEmployeeContext } from "../time-tracking/server";
import {
  calculateNetLeave, balanceByBucket, allocateFifo, dateInZone, projectAccruals, projectAvailableAt,
  assertJurisdictionSettings, type LeaveBucket, type LedgerLine, type LeaveUnitRules, type AccrualRule, type Portion, type Holiday
} from "./engine.ts";
import {checkPlannedLeaveRules,type LeavePreviewConstraints} from "./policy-preflight";
import {planPartialLeave,type PartialLeaveInterval} from "./intervals";

type Json = Record<string, unknown>;
type LeavePolicyRow = {
  id: string; tenant_id: string; category: string; jurisdiction_code: string; is_paid: boolean; is_active: boolean;
  policy_config: { unit_settings?: LeaveUnitRules; accrual_and_tenure?: AccrualRule & {waiting_period_days_from_hire?:number}; carryover_and_expiration?: Json; request_constraints?: Json; payroll_and_compliance?: Json };
};
const portions = ["FULL_DAY", "HALF_DAY_AM", "HALF_DAY_PM", "HOURLY"] as const;
const unmetered = new Set(["UNPAID_LEAVE","SICK_LEAVE_SOCIAL_SECURITY","MATERNITY_PATERNITY","JURY_DUTY_CIVIC"]);
function validDate(v: unknown) { return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v+"T00:00:00Z")); }
const failure = (error: string): never => { throw new Error(error); };
function portion(v: unknown): Portion {
  return typeof v === "string" && portions.includes(v as Portion) ? v as Portion : "FULL_DAY";
}
function dateShift(date: string, delta: number) {
  return new Date(Date.parse(date+"T00:00:00Z")+delta*86400000).toISOString().slice(0,10);
}
async function fetchLedger(a: TtActor, employeeId: string, policyId: string): Promise<LedgerLine[]> {
  const lines: LedgerLine[] = [];
  for (let page=0;page<20;page++) {
    const { data, error } = await a.admin.from("leave_ledger_entries")
      .select("bucket_id,units_delta,effective_date,transaction_type")
      .eq("tenant_id",a.org).eq("employee_id",employeeId).eq("policy_id",policyId)
      .order("created_at",{ascending:true}).order("id",{ascending:true})
      .range(page*1000,page*1000+999);
    if (error) failure("LEAVE_LEDGER_UNAVAILABLE");
    for (const e of data ?? []) lines.push({bucketId:e.bucket_id,unitsDelta:Number(e.units_delta),effectiveDate:e.effective_date,transactionType:e.transaction_type});
    if ((data ?? []).length<1000) return lines;
  }
  return failure("LEAVE_LEDGER_PAGINATION_LIMIT");
}
export type PreparedLeave = {
  employeeId: string; policy: LeavePolicyRow; onDate: string; startDate: string; endDate: string; employeeTimezone:string;
  startPortion: Portion; endPortion: Portion; requestedHours: number | null;
  net: ReturnType<typeof calculateNetLeave>; balance: ReturnType<typeof projectAvailableAt>;
  actualAllocations: Array<{bucketId:string;units:number}>; needsFutureAccrual: boolean;
  unmetered: boolean; policyWarnings:string[];
  partialRequested:boolean; partialInterval:PartialLeaveInterval|null;partialBlocker:string|null;
};
export async function prepareLeave(a: TtActor, body: Json): Promise<PreparedLeave> {
  const employeeId = body.employeeId === undefined || body.employeeId === "me" ? a.employeeId : body.employeeId;
  const policyId = body.policyId;
  if (!isUuid(employeeId) || (employeeId !== a.employeeId && !a.isAdmin)) failure("LEAVE_EMPLOYEE_FORBIDDEN");
  if (!isUuid(policyId) || !validDate(body.startDate) || !validDate(body.endDate)) failure("LEAVE_REQUEST_INVALID");
  const startDate = body.startDate as string, endDate = body.endDate as string;
  const { data: p, error: policyError } = await a.admin.from("time_off_policies")
    .select("id,tenant_id,category,jurisdiction_code,is_paid,is_active,policy_config")
    .eq("tenant_id",a.org).eq("id",policyId).maybeSingle();
  if (policyError || !p?.is_active) failure("LEAVE_POLICY_UNAVAILABLE");
  const policy = p as LeavePolicyRow, unitSettings = policy.policy_config?.unit_settings;
  if (!unitSettings || !["DAYS","HOURS"].includes(unitSettings.tracking_unit)) failure("LEAVE_POLICY_CONFIG_INVALID");
  const ctx = await loadEmployeeContext(a.admin,a.org,employeeId,startDate);
  if (!ctx) failure("LEAVE_EMPLOYEE_NOT_FOUND");
  const onDate = dateInZone(new Date().toISOString(),ctx.timezone);
  const {data:employment,error:employmentError}=await a.admin.from("tt_employees")
    .select("hired_on").eq("organization_id",a.org).eq("id",employeeId).maybeSingle();
  if(employmentError||!employment)failure("LEAVE_EMPLOYMENT_UNAVAILABLE");
  if (startDate<onDate) failure("LEAVE_IN_PAST");
  const { data: assignments, error: assignmentError } = await a.admin
    .from("employee_time_off_policy_assignments")
    .select("id")
    .eq("tenant_id", a.org).eq("employee_id", employeeId).eq("policy_id", policyId)
    .lte("effective_from", startDate)
    .or("effective_to.is.null,effective_to.gte." + endDate)
    .limit(1);
  if (assignmentError) failure("LEAVE_ASSIGNMENT_LOOKUP_FAILED");
  if (!assignments?.length) failure("LEAVE_POLICY_NOT_ASSIGNED");
  const startPortion = portion(body.startDayPortion), endPortion = portion(body.endDayPortion);
  const requestedHours = body.requestedHoursPerDay === undefined || body.requestedHoursPerDay === null ? null : Number(body.requestedHoursPerDay);
  if (requestedHours !== null && (!Number.isFinite(requestedHours)||requestedHours<=0||requestedHours>24)) failure("INVALID_HOURS");
  const {data:shifts,error:shiftError} = await a.admin.from("tt_shifts_scheduled")
    .select("id,start_utc,end_utc,expected_break_minutes")
    .eq("organization_id",a.org).eq("employee_id",employeeId)
    .in("status",["SCHEDULED","COVERED","ON_LEAVE"])
    .gte("start_utc",dateShift(startDate,-2)+"T00:00:00Z")
    .lt("start_utc",dateShift(endDate,3)+"T00:00:00Z");
  if (shiftError) failure("LEAVE_SCHEDULE_UNAVAILABLE");
  // Do not silently turn a missing schedule into zero deductible vacation days.
  if (!unitSettings.count_calendar_days_instead_of_workdays && (!shifts || !shifts.length)) failure("LEAVE_SCHEDULE_REQUIRED");
  const holidays: Holiday[] = [];
  if (ctx.holidayCalendarId) {
    const {data:rows,error} = await a.admin.from("tt_holidays").select("holiday_date,name,is_mandatory_rest")
      .eq("calendar_id",ctx.holidayCalendarId).gte("holiday_date",startDate).lte("holiday_date",endDate);
    if (error) failure("LEAVE_HOLIDAYS_UNAVAILABLE");
    for (const h of rows ?? []) holidays.push({date:h.holiday_date,name:h.name,isMandatoryStatutory:h.is_mandatory_rest});
  }
  const { data:branch } = ctx.employee.branch_id
    ? await a.admin.from("tt_branches").select("region_code").eq("organization_id",a.org).eq("id",ctx.employee.branch_id).maybeSingle()
    : {data:null};
  const region = (branch?.region_code ?? "").toUpperCase(), country = region.slice(0,2) || policy.jurisdiction_code.slice(0,2);
  if (/^[A-Z]{2}$/.test(country)) {
    const { data:calendars,error } = await a.admin.from("holiday_calendars").select("country_code,region_code,holidays")
      .eq("tenant_id",a.org).eq("country_code",country);
    if (error) failure("LEAVE_HOLIDAYS_UNAVAILABLE");
    for (const c of calendars ?? []) if (!c.region_code || (region && c.region_code===region)) {
      if (Array.isArray(c.holidays)) for (const h of c.holidays) {
        if (h && typeof h==="object" && "date" in h && typeof h.date==="string") holidays.push({date:h.date});
      }
    }
  }
  // IMSS-certified incapacity spans calendar days, including weekly rest and
  // public holidays; it does not consume the employee's vacation balance.
  const effectiveUnitSettings = policy.category === "SICK_LEAVE_SOCIAL_SECURITY" &&
    policy.jurisdiction_code === "MX_LFT"
    ? {...unitSettings,count_calendar_days_instead_of_workdays:true,
        exclude_public_holidays:false,exclude_weekly_rest_days:false}
    : unitSettings;
  const net = calculateNetLeave({
    startDate,endDate,timezone:ctx.timezone,
    shifts:(shifts??[]).map(s=>({id:s.id,startUtc:s.start_utc,endUtc:s.end_utc,expectedBreakMinutes:s.expected_break_minutes})),
    holidays,settings:effectiveUnitSettings,startDayPortion:startPortion,endDayPortion:endPortion,requestedHoursPerDay:requestedHours
  });
  if (!net.netUnits && !unmetered.has(policy.category)) failure("LEAVE_ZERO_WORKING_UNITS");
  const partialRequested=startPortion!=="FULL_DAY"||endPortion!=="FULL_DAY"||requestedHours!==null;
  let partialInterval:PartialLeaveInterval|null=null;
  let partialBlocker:string|null=null;
  if(partialRequested){
    try{
      if(startDate!==endDate)failure("PARTIAL_ONE_DATE_ONLY");
      const activePortion=startPortion==="FULL_DAY"?endPortion:startPortion;
      if(startPortion!=="FULL_DAY"&&endPortion!=="FULL_DAY"&&startPortion!==endPortion)
        failure("PARTIAL_PORTION_CONFLICT");
      const candidates=(shifts??[]).filter(shift=>dateInZone(shift.start_utc,ctx.timezone)===startDate);
      if(candidates.length!==1)failure("PARTIAL_ONE_SCHEDULED_SHIFT_REQUIRED");
      const sh=candidates[0];
      const offset=body.startOffsetMinutes===undefined||body.startOffsetMinutes===null
        ?null:Number(body.startOffsetMinutes);
      partialInterval=planPartialLeave({
        shift:{id:sh.id,startUtc:sh.start_utc,endUtc:sh.end_utc,
          expectedBreakMinutes:sh.expected_break_minutes},
        date:startDate,timezone:ctx.timezone,portion:activePortion,
        unit:effectiveUnitSettings.tracking_unit,requestedHours,startOffsetMinutes:offset
      });
      if(Math.abs(partialInterval.netUnits-net.netUnits)>0.00001)
        failure("PARTIAL_NET_UNIT_MISMATCH");
    }catch(error){
      partialBlocker=(error as Error).message;
      partialInterval=null;
    }
  }
  const policyWarnings=checkPlannedLeaveRules({
    category:policy.category,startDate,endDate,today:onDate,netUnits:net.netUnits,
    trackingUnit:effectiveUnitSettings.tracking_unit,
    standardHoursPerDay:effectiveUnitSettings.standard_hours_per_day,
    hiredOn:employment.hired_on,
    waitingPeriodDays:policy.policy_config.accrual_and_tenure?.waiting_period_days_from_hire??0,
    constraints:policy.policy_config.request_constraints as LeavePreviewConstraints|undefined
  });
  const {data:dbBuckets,error:bucketsError} = await a.admin.from("employee_accrual_buckets")
    .select("id,effective_from,expires_at,is_closed,cycle_label")
    .eq("tenant_id",a.org).eq("employee_id",employeeId).eq("policy_id",policyId);
  if (bucketsError) failure("LEAVE_BUCKETS_UNAVAILABLE");
  const buckets:LeaveBucket[]=(dbBuckets??[]).map(b=>({id:b.id,effectiveFrom:b.effective_from,expiresAt:b.expires_at,isClosed:b.is_closed,cycleLabel:b.cycle_label}));
  const ledger = await fetchLedger(a,employeeId,policyId);
  const noBalanceRequired=unmetered.has(policy.category)||policy.policy_config?.accrual_and_tenure?.frequency==="NONE_UNLIMITED";
  let projected:ReturnType<typeof projectAccruals>=[];
  if (!noBalanceRequired && startDate>onDate) {
    if (!employment.hired_on) failure("LEAVE_HIRE_DATE_REQUIRED");
    const accrual=policy.policy_config.accrual_and_tenure;
    if (!accrual) failure("LEAVE_ACCRUAL_POLICY_MISSING");
    const expiration=policy.policy_config.carryover_and_expiration;
    const neverExpire = expiration?.never_expire_accrued_balance === true ||
      (policy.jurisdiction_code === "US_CA" && policy.is_paid &&
        ["VACATION_STATUTORY", "PERSONAL_PTO"].includes(policy.category));
    const expirationMonths = Number(expiration?.expire_statutory_after_months ?? 0);
    projected=projectAccruals({from:onDate,through:startDate,hiredOn:employment.hired_on,rule:accrual,
      jurisdiction:policy.jurisdiction_code,knownBucketEffectiveDates:buckets.map(b=>b.effectiveFrom),
      neverExpire, expirationMonths: Number.isInteger(expirationMonths) ? expirationMonths : null});
  }
  const balance=projectAvailableAt({asOf:onDate,requestedStart:startDate,
    requiredUnits:noBalanceRequired?0:net.netUnits,buckets,ledger,projected});
  // A bucket expiring before the requested leave start cannot fund that request,
  // even if it was still spendable on the submission date.
  const actual=allocateFifo(noBalanceRequired?0:net.netUnits,buckets,balanceByBucket(buckets,ledger,startDate),startDate);
  const usesNotYetEffectiveBucket=actual.allocations.some(x=> {
    const b=buckets.find(b=>b.id===x.bucketId);
    return !!b && b.effectiveFrom>onDate;
  });
  const needsFutureAccrual=!noBalanceRequired && (actual.shortfall>0 || usesNotYetEffectiveBucket ||
    balance.allocations.some(x=>x.bucketId.startsWith("forecast:")));
  return {employeeId,policy,onDate,startDate,endDate,employeeTimezone:ctx.timezone,startPortion,endPortion,requestedHours,net,balance,
    actualAllocations:actual.allocations.map(a=>({bucketId:a.bucketId,units:a.units})),
    needsFutureAccrual,unmetered:noBalanceRequired,policyWarnings,
    partialRequested,partialInterval,partialBlocker};
}
export async function submitLeave(a:TtActor,body:Json) {
  const p=await prepareLeave(a,body);
  if (p.employeeId !== a.employeeId) failure("EMPLOYEE_SELF_SERVICE_ONLY");
  if (p.policyWarnings.length) failure(p.policyWarnings[0]);
  if (p.partialRequested && (!p.partialInterval || p.partialBlocker))
    failure(p.partialBlocker??"PARTIAL_INTERVAL_REQUIRED");
  if (!p.unmetered && !p.balance.sufficient) failure("LEAVE_INSUFFICIENT_PROJECTED_BALANCE");
  // Future promises are projected, never inserted as earned grants or secretly overdrawn.
  if (p.needsFutureAccrual) failure("LEAVE_FUTURE_ACCRUAL_REQUIRES_MATURITY");
  if (p.policy.jurisdiction_code==="US_CA" && p.policy.is_paid) {
    const {data:db}=await a.admin.from("employee_accrual_buckets").select("expires_at")
      .eq("tenant_id",a.org).eq("employee_id",p.employeeId).eq("policy_id",p.policy.id);
    for (const b of db??[]) assertJurisdictionSettings("US_CA",p.policy.category,b.expires_at,true);
  }
  const reason=typeof body.reason==="string" ? body.reason.trim().slice(0,4000) : null;
  const attachmentUrl=typeof body.attachmentUrl==="string" ? body.attachmentUrl.slice(0,2000) : null;
  const certificate=typeof body.socialSecurityCertificateFolio==="string"?body.socialSecurityCertificateFolio.slice(0,64):null;
  const delegate=typeof body.delegateEmployeeId==="string"&&isUuid(body.delegateEmployeeId)?body.delegateEmployeeId:null;
  const idempotency=typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)
    ?body.idempotencyKey:randomUUID();
  const common={
    p_tenant:a.org,p_employee:p.employeeId,p_policy:p.policy.id,p_actor:a.userId,
    p_reason:reason,p_attachment:attachmentUrl,p_certificate:certificate,
    p_delegate:delegate,p_allocations:p.unmetered?[]:p.actualAllocations,p_idempotency:idempotency
  };
  const {data,error}=p.partialRequested&&p.partialInterval
    ?await a.admin.rpc("leave_submit_partial_request",{
      ...common,p_date:p.startDate,
      p_portion:p.startPortion==="FULL_DAY"?p.endPortion:p.startPortion,
      p_hours:p.requestedHours,p_units:p.net.netUnits,p_shift:p.partialInterval.shiftId,
      p_interval_start:p.partialInterval.startUtc,p_interval_end:p.partialInterval.endUtc
    })
    :await a.admin.rpc("leave_submit_request",{
      ...common,p_start:p.startDate,p_end:p.endDate,p_start_portion:p.startPortion,
      p_end_portion:p.endPortion,p_hours:p.requestedHours,
      p_calendar_days:p.net.calendarDays,p_net_units:p.net.netUnits,
      p_excluded:p.net.excluded
    });
  if (error) failure("LEAVE_REQUEST_TRANSACTION_FAILED:"+error.message.slice(0,100));
  return {requestId:data,status:"PENDING_APPROVAL",net:p.net,projection:p.balance};
}
/**
 * MX statutory vacation on the next annual anniversary can be queued as a
 * NON-SPENDABLE intent. No earned balance, hold, leave approval or payroll line
 * is created until the employee converts it after a real grant exists.
 */
export async function queueFutureLeave(a:TtActor,body:Json){
 const p=await prepareLeave(a,body);
 if(p.employeeId!==a.employeeId)failure("EMPLOYEE_SELF_SERVICE_ONLY");
 if(p.policyWarnings.length)failure(p.policyWarnings[0]);
 if(p.partialRequested)failure("FUTURE_INTENT_FULL_DAY_ONLY");
 if(p.policy.jurisdiction_code!=="MX_LFT"||
    p.policy.category!=="VACATION_STATUTORY"||
    p.policy.policy_config?.accrual_and_tenure?.frequency!=="ANNUAL_ANNIVERSARY"||
    p.policy.policy_config?.unit_settings?.tracking_unit!=="DAYS")
   failure("FUTURE_INTENT_MX_ANNIVERSARY_ONLY");
 if(!p.needsFutureAccrual||!p.balance.sufficient)
   failure("FUTURE_INTENT_REQUIRES_VALID_PROJECTED_ACCRUAL");
 const {data:rows,error}=await a.admin.from("employee_accrual_buckets")
   .select("id,effective_from,expires_at,is_closed,cycle_label")
   .eq("tenant_id",a.org).eq("employee_id",p.employeeId).eq("policy_id",p.policy.id)
   .lte("effective_from",p.onDate);
 if(error)failure("LEAVE_FUTURE_BALANCE_UNAVAILABLE");
 const earnedBuckets:LeaveBucket[]=(rows??[]).map(b=>({
  id:b.id,effectiveFrom:b.effective_from,expiresAt:b.expires_at,
  isClosed:b.is_closed,cycleLabel:b.cycle_label
 })).filter(b=>!b.expiresAt||b.expiresAt>=p.startDate);
 const ledger=await fetchLedger(a,p.employeeId,p.policy.id);
 const earned=balanceByBucket(earnedBuckets,ledger,p.onDate);
 const projectedUnits=allocateFifo(p.net.netUnits,earnedBuckets,earned,p.startDate).shortfall;
 if(projectedUnits<=0)failure("FUTURE_INTENT_NOT_REQUIRED");
 const reason=typeof body.reason==="string"?body.reason.trim().slice(0,4000):null;
 const idempotencyKey=typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)
   ?body.idempotencyKey:randomUUID();
 const {data,error:queueError}=await a.admin.rpc("leave_queue_mx_future_reservation",{
  p_tenant:a.org,p_employee:p.employeeId,p_policy:p.policy.id,p_actor:a.userId,
  p_start:p.startDate,p_end:p.endDate,p_requested_units:p.net.netUnits,
  p_projected_units:projectedUnits,p_reason:reason,p_idempotency:idempotencyKey
 });
 if(queueError)failure("LEAVE_FUTURE_QUEUE_FAILED:"+queueError.message.slice(0,130));
 return {reservationId:data,status:"WAITING_ACCRUAL",requestedUnits:p.net.netUnits,
  projectedUnits,projectionOnly:true,approved:false};
}

/** Mandatory clock-in gate: used by the existing punches API before opening a session. */
export async function isClockInBlocked(a:TtActor,employeeId:string,punchAtUtc:string,timezone:string) {
  const date=dateInZone(punchAtUtc,timezone);
  const {data,error}=await a.admin.from("leave_requests").select("id,policy_id,excluded_dates_breakdown")
    .eq("tenant_id",a.org).eq("employee_id",employeeId).eq("status","APPROVED")
    .lte("start_date",date).gte("end_date",date);
  if (error) failure("LEAVE_CLOCK_IN_GUARD_UNAVAILABLE");
  const actualLeave = (data??[]).filter(r=>!Array.isArray(r.excluded_dates_breakdown) ||
    !r.excluded_dates_breakdown.some((excluded:{date?:unknown})=>excluded?.date===date));
  if (!actualLeave.length) return false;
  const {data:policies,error:policyError}=await a.admin.from("time_off_policies").select("id,policy_config")
    .eq("tenant_id",a.org).in("id",[...new Set(actualLeave.map(d=>d.policy_id))]);
  if (policyError) failure("LEAVE_CLOCK_IN_GUARD_UNAVAILABLE");
  const blocking=new Set((policies??[]).filter(p=>
    p.policy_config?.payroll_and_compliance?.block_clock_in_during_leave===true).map(p=>p.id));
  const protectedLeaves=actualLeave.filter(r=>blocking.has(r.policy_id));
  if(!protectedLeaves.length)return false;
  const {data:rows,error:requestError}=await a.admin.from("leave_requests")
    .select("id,start_day_portion,end_day_portion,requested_hours_per_day")
    .eq("tenant_id",a.org).in("id",protectedLeaves.map(r=>r.id));
  if(requestError)failure("LEAVE_CLOCK_IN_GUARD_UNAVAILABLE");
  if((rows??[]).some(r=>r.start_day_portion==="FULL_DAY"&&r.end_day_portion==="FULL_DAY"&&
    r.requested_hours_per_day===null))return true;
  const partialIds=(rows??[]).map(r=>r.id);
  if(!partialIds.length)return false;
  const {data:covered,error:intervalError}=await a.admin.from("leave_request_intervals")
    .select("id").eq("tenant_id",a.org).eq("employee_id",employeeId)
    .in("request_id",partialIds).lte("start_utc",punchAtUtc).gt("end_utc",punchAtUtc).limit(1);
  if(intervalError)failure("LEAVE_CLOCK_IN_GUARD_UNAVAILABLE");
  return !!covered?.length;
}
