import {ttActor,json} from "../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"admin",rate:["leave-shift-eligible-list",75]
 });
 if("error" in a)return a.error;
 // Restrict to shifts explicitly tied to already-approved interval leave.
 const {data:intervals,error:intervalError}=await a.admin.from("leave_request_intervals")
  .select("request_id,shift_id,employee_id").eq("tenant_id",a.org)
  .order("created_at",{ascending:false}).limit(200);
 if(intervalError)return json({error:"LEAVE_SHIFT_ELIGIBLE_UNAVAILABLE"},503);
 const requestIds=[...new Set((intervals??[]).map(x=>x.request_id))];
 const {data:requests,error:reqError}=requestIds.length?
  await a.admin.from("leave_requests").select("id,status,employee_id")
   .eq("tenant_id",a.org).eq("status","APPROVED").in("id",requestIds):
  {data:[],error:null};
 if(reqError)return json({error:"LEAVE_SHIFT_ELIGIBLE_UNAVAILABLE"},503);
 const approvedOwners=new Map((requests??[]).map(x=>[x.id,x.employee_id]));
 const filtered=(intervals??[]).filter(x=>approvedOwners.get(x.request_id)===x.employee_id);
 const shiftIds=[...new Set(filtered.map(x=>x.shift_id))];
 const {data:shifts,error:shiftError}=shiftIds.length?
  await a.admin.from("tt_shifts_scheduled")
   .select("id,employee_id,start_utc,end_utc,expected_break_minutes")
   .eq("organization_id",a.org).in("id",shiftIds):
  {data:[],error:null};
 if(shiftError)return json({error:"LEAVE_SHIFT_ELIGIBLE_UNAVAILABLE"},503);
 const shiftsById=new Map((shifts??[]).map(x=>[x.id,x]));
 return json({eligible:filtered.flatMap(i=>{
  const shift=shiftsById.get(i.shift_id);
  // Never expose or propose a change to a different employee's shift.
  if (!shift || shift.employee_id !== i.employee_id) return [];
  return [{requestId:i.request_id,shiftId:i.shift_id,
   employeeId:i.employee_id,startUtc:shift.start_utc,endUtc:shift.end_utc,
   breakMinutes:shift.expected_break_minutes}];
 })});
}
