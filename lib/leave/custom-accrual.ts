/**
 * Deterministic policy-driven PTO grant planner. It never changes balances:
 * the server posts each planned grant through the immutable leave_grant_bucket RPC.
 * All dates use ISO calendar days, not device-local Date parsing.
 */
import { datePlusMonths, mxStatutoryDays } from "./engine.ts";

export type PolicyAccrualFrequency =
  "ANNUAL_ANNIVERSARY" | "ANNUAL_CALENDAR_JAN1" | "MONTHLY" |
  "SEMI_MONTHLY" | "BIWEEKLY" | "HOURLY_WORKED" | "NONE_UNLIMITED";
export type AccrualPolicy = {
  category: string; jurisdictionCode: string; isPaid: boolean;
  unit: "DAYS" | "HOURS"; standardHoursPerDay: number;
  frequency: PolicyAccrualFrequency;
  tenureTiers: Array<{ min_years: number; max_years: number; annual_entitlement: number }>;
  neverExpire: boolean; expiryMonths: number; waitingDays: number;\n  accrueDuringWaiting: boolean; prorateFirstYear: boolean;
};
export type PlannedGrant = { date: string; cycle: string; units: number; expiresAt: string | null; mxAnniversary: boolean };
export type PlanInput = { hiredOn: string; effectiveFrom: string; effectiveTo: string | null;
  asOf: string; backfillDays: number; policy: AccrualPolicy };

const iso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s + "T00:00:00Z")) &&
  new Date(s + "T00:00:00Z").toISOString().slice(0,10) === s;
const epoch = (s:string) => Math.trunc(Date.parse(s + "T00:00:00Z") / 86400000);
const dateAt = (d:number) => new Date(d*86400000).toISOString().slice(0,10);
const units = (n:number) => Math.round(n*10000)/10000;

export function completedLeaveYears(hiredOn:string, date:string) {
  const delta=Number(date.slice(0,4))-Number(hiredOn.slice(0,4));
  return Math.max(0,delta-(date < datePlusMonths(hiredOn,delta*12) ? 1 : 0));
}
export function yearlyEntitlement(policy:AccrualPolicy, completedYears:number) {
  const years=Math.max(1,completedYears);
  const tier=policy.tenureTiers.find(t => t.min_years<=years && years<=t.max_years);
  if (!tier && policy.jurisdictionCode!=="MX_LFT") throw Error("MISSING_TENURE_TIER");
  const requested=tier?.annual_entitlement??0;
  const minimum=policy.category==="VACATION_STATUTORY" && policy.jurisdictionCode==="MX_LFT"
    ? mxStatutoryDays(years) * (policy.unit==="HOURS" ? policy.standardHoursPerDay : 1) : 0;
  return Math.max(requested,minimum);
}
export function planPolicyGrants(x:PlanInput):PlannedGrant[] {
  const p=x.policy;
  if (![x.hiredOn,x.effectiveFrom,x.asOf].every(iso) || (x.effectiveTo!==null && !iso(x.effectiveTo)) ||
    !Number.isInteger(x.backfillDays)||x.backfillDays<0||x.backfillDays>366)
    throw Error("INVALID_ACCRUAL_WINDOW");
  if (p.frequency==="NONE_UNLIMITED") return [];
  if (p.frequency==="HOURLY_WORKED") throw Error("HOURS_WORKED_REQUIRES_TIME_RECORDS");
  if (p.category==="COMP_TIME_USED" || p.category==="UNPAID_LEAVE" ||
    p.category==="SICK_LEAVE_SOCIAL_SECURITY" || p.category==="MATERNITY_PATERNITY" ||
    p.category==="JURY_DUTY_CIVIC") return [];
  const today=epoch(x.asOf), first=Math.max(epoch(x.hiredOn),epoch(x.effectiveFrom),today-x.backfillDays);
  const result:PlannedGrant[]=[];
  for(let day=first;day<=today;day++){
    const date=dateAt(day);
    if(x.effectiveTo && date>x.effectiveTo) continue;
    const tenure=completedLeaveYears(x.hiredOn,date);
    let denominator=1, payable=false;
    if(p.frequency==="ANNUAL_ANNIVERSARY")
      payable=tenure>=1 && date===datePlusMonths(x.hiredOn,tenure*12);
    else if(p.frequency==="ANNUAL_CALENDAR_JAN1")
      payable=date.endsWith("-01-01") && day>epoch(x.hiredOn);
    else if(p.frequency==="MONTHLY"){
      payable=date.endsWith("-01") && day>epoch(x.hiredOn); denominator=12;
    } else if(p.frequency==="SEMI_MONTHLY"){
      payable=(date.endsWith("-01")||date.endsWith("-16")) && day>epoch(x.hiredOn); denominator=24;
    } else if(p.frequency==="BIWEEKLY"){
      payable=(day-epoch(x.hiredOn))>0 && (day-epoch(x.hiredOn))%14===0; denominator=26;
    }
    if(!payable) continue;
    if(!p.accrueDuringWaiting && day<epoch(x.hiredOn)+p.waitingDays) continue;
    const annual=yearlyEntitlement(p,tenure);
    // First calendar-year benefit may be prorated from hire through December 31.
    const firstCalendarGrant=p.frequency==="ANNUAL_CALENDAR_JAN1" &&
      Number(date.slice(0,4))===Number(x.hiredOn.slice(0,4))+1;
    const firstYearFraction=firstCalendarGrant && p.prorateFirstYear ?
      (epoch(`${Number(date.slice(0,4))-1}-12-31`)-epoch(x.hiredOn)+1)/
      (epoch(`${date.slice(0,4)}-01-01`)-epoch(`${Number(date.slice(0,4))-1}-01-01`)) : 1;
    const qty=units(annual*firstYearFraction/denominator);
    if(qty<=0) continue;
    // Mexican statutory vacation does not expire automatically even if a tenant
    // entered an expiration figure; established rights need legal review.
    const neverExpire=p.neverExpire ||
      (p.jurisdictionCode==="US_CA" && p.isPaid && ["PERSONAL_PTO","VACATION_STATUTORY"].includes(p.category)) ||
      (p.jurisdictionCode==="MX_LFT" && p.category==="VACATION_STATUTORY");
    const expiresAt=!neverExpire&&p.expiryMonths>0
      ?datePlusMonths(date,p.expiryMonths):null;
    const mxAnniversary=p.category==="VACATION_STATUTORY" &&
      p.jurisdictionCode==="MX_LFT" && p.frequency==="ANNUAL_ANNIVERSARY";
    const suffix=mxAnniversary
      ? `MX-ANV-${date}-Y${tenure}`
      : `POL-${p.frequency.slice(0,3)}-${date}-Y${tenure}`;
    result.push({date,cycle:suffix,units:qty,expiresAt,mxAnniversary});
  }
  return result;
}
