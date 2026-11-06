/**
 * Preview-only analogue of DB leave_validate_request_constraints().
 * The database trigger remains authoritative and rechecks everything at commit.
 */
export type LeavePreviewConstraints = {
  min_advance_notice_days?: number;
  min_advance_notice_for_long_leave_days?: number;
  long_leave_threshold_days?: number;
  min_consecutive_days_per_request?: number;
  max_consecutive_days_per_request?: number;
  blackout_periods?: Array<{start_date:string;end_date:string;reason?:string}>;
};
export type LeavePolicyPreflightInput = {
  category:string; startDate:string; endDate:string; today:string; netUnits:number;
  trackingUnit:"DAYS"|"HOURS"; standardHoursPerDay:number;
  hiredOn:string|null;
  waitingPeriodDays:number;
  constraints?:LeavePreviewConstraints;
};
function asDay(date:string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("INVALID_DATE");
  const ms=Date.parse(date+"T00:00:00Z");
  if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==date) throw new Error("INVALID_DATE");
  return Math.trunc(ms/86_400_000);
}
function validNum(value:unknown, fallback:number){
  return typeof value==="number"&&Number.isFinite(value)?value:fallback;
}
export function checkPlannedLeaveRules(p:LeavePolicyPreflightInput):string[]{
  if(!["VACATION_STATUTORY","PERSONAL_PTO","COMP_TIME_USED"].includes(p.category))return [];
  const start=asDay(p.startDate), end=asDay(p.endDate), now=asDay(p.today), c=p.constraints??{};
  const errors:string[]=[];
  const hours=p.trackingUnit==="HOURS"?p.standardHoursPerDay:1;
  const min=validNum(c.min_consecutive_days_per_request,1)*hours;
  const max=validNum(c.max_consecutive_days_per_request,366)*hours;
  if(p.netUnits<min||p.netUnits>max)errors.push("LEAVE_REQUEST_LENGTH_OUT_OF_POLICY");
  const threshold=validNum(c.long_leave_threshold_days,5)*hours;
  const notice=validNum(c.min_advance_notice_days,0);
  const longNotice=validNum(c.min_advance_notice_for_long_leave_days,0);
  const required=p.netUnits>threshold?Math.max(notice,longNotice):notice;
  if(start<now+Math.max(0,required))errors.push("LEAVE_ADVANCE_NOTICE_REQUIRED");
  const waiting=validNum(p.waitingPeriodDays,0);
  if(waiting>0&&(!p.hiredOn||start<asDay(p.hiredOn)+waiting))errors.push("LEAVE_WAITING_PERIOD_NOT_MET");
  if((c.blackout_periods??[]).some(b=>asDay(b.start_date)<=end&&asDay(b.end_date)>=start))
   errors.push("LEAVE_BLACKOUT_PERIOD");
  return errors;
}
