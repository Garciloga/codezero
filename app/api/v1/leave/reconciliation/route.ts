import {ttActor,isUuid,json} from "../../../../../lib/time-tracking/server";
import {loadApprovedPartialLeaveIntervals} from "../../../../../lib/time-tracking/leave-coverage-server";
import {reconcileScheduledShift} from "../../../../../lib/time-tracking/leave-reconciliation";
export const dynamic="force-dynamic";export const runtime="nodejs";

/**
 * Read-only, authenticated attendance evidence. Never updates Time Tracking,
 * paid minutes, benefits, or payroll; the worker's actual punches remain source of truth.
 */
export async function GET(req:Request){
 const url=new URL(req.url);
 const a=await ttActor(req,url.searchParams.get("organizationId"),{
  mutating:false,need:"member",rate:["leave-reconciliation",100]
 });
 if("error" in a)return a.error;
 const shiftId=url.searchParams.get("shiftId");
 if(!isUuid(shiftId))return json({error:"INVALID_SHIFT"},400);
 const {data:shift,error:shiftErr}=await a.admin.from("tt_shifts_scheduled")
  .select("id,organization_id,employee_id,start_utc,end_utc,expected_break_minutes")
  .eq("organization_id",a.org).eq("id",shiftId).maybeSingle();
 if(shiftErr)return json({error:"LEAVE_SHIFT_UNAVAILABLE"},503);
 if(!shift)return json({error:"NOT_FOUND"},404);
 if(shift.employee_id!==a.employeeId&&!a.isAdmin){
  if(!a.isManager)return json({error:"NOT_FOUND"},404);
  const {data:target,error:empErr}=await a.admin.from("tt_employees")
   .select("user_id").eq("organization_id",a.org).eq("id",shift.employee_id).maybeSingle();
  if(empErr||!target?.user_id)return json({error:"NOT_FOUND"},404);
  const {data:membership,error:memberErr}=await a.admin.from("organization_memberships")
   .select("user_id").eq("organization_id",a.org).eq("user_id",target.user_id)
   .eq("reports_to",a.userId).eq("active",true).maybeSingle();
  if(memberErr||!membership)return json({error:"NOT_FOUND"},404);
 }
 const {data:sessions,error:sessionsErr}=await a.admin.from("tt_work_sessions")
  .select("id,clock_in_utc,clock_out_utc,state").eq("organization_id",a.org)
  .eq("employee_id",shift.employee_id).eq("scheduled_shift_id",shift.id)
  .order("created_at",{ascending:true}).limit(100);
 if(sessionsErr)return json({error:"LEAVE_RECONCILIATION_SESSIONS_UNAVAILABLE"},503);
 if((sessions??[]).length===100)return json({error:"LEAVE_RECONCILIATION_SESSION_LIMIT"},409);
 try{
  const approvedLeaves=await loadApprovedPartialLeaveIntervals(a.admin,a.org,shift.employee_id,shift.id);
  const result=reconcileScheduledShift({
   shift:{startUtc:shift.start_utc,endUtc:shift.end_utc,
     expectedBreakMinutes:shift.expected_break_minutes},
   sessions:(sessions??[]).map(s=>({id:s.id,clockInUtc:s.clock_in_utc,
     clockOutUtc:s.clock_out_utc,state:s.state})),
   approvedLeaves,nowUtc:new Date().toISOString()
  });
  return json({shiftId:shift.id,employeeId:shift.employee_id,...result});
 }catch{return json({error:"LEAVE_RECONCILIATION_UNAVAILABLE"},503);}
}
