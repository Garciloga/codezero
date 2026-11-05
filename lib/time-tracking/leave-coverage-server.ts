import "server-only";
import type {createAdminSupabase} from "../admin";
import type { ApprovedPartialLeaveInterval } from "./leave-attendance-window";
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
