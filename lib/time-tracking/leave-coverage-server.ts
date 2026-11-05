import "server-only";
import type {createAdminSupabase} from "../admin";
import type {ScheduledShift} from "./types";

type Admin=ReturnType<typeof createAdminSupabase>;
export type ApprovedPartialLeaveInterval={startUtc:string;endUtc:string};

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
 * Proactive shift status should use the remaining attendance window for
 * boundary-aligned PTO, while the original scheduled shift stays immutable.
 */
export function attendanceWindowForPartialLeave(
 shift:ScheduledShift|null, intervals:ApprovedPartialLeaveInterval[]
):ScheduledShift|null{
 if(!shift||!intervals.length)return shift;
 let begin=Date.parse(shift.startUtc),end=Date.parse(shift.endUtc);
 for(const p of intervals){
   const start=Date.parse(p.startUtc),stop=Date.parse(p.endUtc);
   if(start===begin&&stop<end)begin=stop;
   else if(stop===end&&start>begin)end=start;
 }
 if(begin>=end)return shift;
 return {...shift,startUtc:new Date(begin).toISOString(),endUtc:new Date(end).toISOString()};
}
