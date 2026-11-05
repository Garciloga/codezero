import "server-only";
import type {createAdminSupabase} from "../admin";
import type { ApprovedPartialLeaveInterval } from "./leave-attendance-window";
import { isApprovedFullDayLeaveOnDate } from "./leave-day-coverage";
export { attendanceWindowForPartialLeave } from "./leave-attendance-window";
export type { ApprovedPartialLeaveInterval } from "./leave-attendance-window";

type Admin=ReturnType<typeof createAdminSupabase>;


/** Fail closed on query errors: a missing Leave lookup may otherwise create unjustified late marks. */
export async function loadApprovedPartialLeaveIntervals(
 admin:Admin,org:string,employeeId:string,shiftId:string|null
):Promise<ApprovedPartialLeaveInterval[]>{
 if(!shiftId)return [];
 const {data:intervals,error}=await admin.from("leave_request_intervals")
   .select("request_id,start_utc,end_utc")
   .eq("tenant_id",org).eq("employee_id",employeeId).eq("shift_id",shiftId);
 if(error)throw new Error("LEAVE_INTERVAL_COVERAGE_UNAVAILABLE");
 if(!intervals?.length)return [];
 const requestIds=[...new Set(intervals.map(i=>i.request_id))];
 const {data:requests,error:requestError}=await admin.from("leave_requests")
   .select("id").eq("tenant_id",org).eq("employee_id",employeeId)
   .eq("status","APPROVED").in("id",requestIds);
 if(requestError)throw new Error("LEAVE_APPROVAL_COVERAGE_UNAVAILABLE");
 const approved=new Set((requests??[]).map(r=>r.id));
 return intervals.filter(i=>approved.has(i.request_id)).map(i=>({
   startUtc:i.start_utc,endUtc:i.end_utc
 }));
}

/**
 * Read only. Approved full-day leave has no partial interval row, so it must
 * be checked separately to avoid a false late/no-show alert.
 */
export async function loadApprovedFullDayLeaveOnDate(
  admin:Admin, org:string, employeeId:string, localDate:string
):Promise<boolean>{
  const {data,error}=await admin.from("leave_requests")
    .select("start_day_portion,end_day_portion,requested_hours_per_day,excluded_dates_breakdown")
    .eq("tenant_id",org).eq("employee_id",employeeId).eq("status","APPROVED")
    .lte("start_date",localDate).gte("end_date",localDate).limit(201);
  if(error || (data??[]).length>200)throw new Error("LEAVE_FULL_DAY_COVERAGE_UNAVAILABLE");
  return isApprovedFullDayLeaveOnDate(data??[],localDate);
}
