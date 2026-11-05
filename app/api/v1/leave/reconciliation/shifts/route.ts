import {ttActor,json} from "../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";

/** HR-only list of shifts associated with approved partial leave. */
export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"admin",rate:["leave-reconciliation-candidates",60]
 });
 if("error" in a)return a.error;
 const {data:intervals,error:intervalError}=await a.admin.from("leave_request_intervals")
  .select("shift_id,request_id").eq("tenant_id",a.org)
  .order("created_at",{ascending:false}).limit(200);
 if(intervalError)return json({error:"LEAVE_CANDIDATES_UNAVAILABLE"},503);
 if(!intervals?.length)return json({shifts:[]});
 const requestIds=[...new Set(intervals.map(i=>i.request_id))];
 const {data:approved,error:reqError}=await a.admin.from("leave_requests")
  .select("id").eq("tenant_id",a.org).eq("status","APPROVED").in("id",requestIds);
 if(reqError)return json({error:"LEAVE_CANDIDATES_UNAVAILABLE"},503);
 const allowed=new Set((approved??[]).map(r=>r.id));
 const ids=[...new Set(intervals.filter(i=>allowed.has(i.request_id)).map(i=>i.shift_id))];
 if(!ids.length)return json({shifts:[]});
 const {data:shifts,error:shiftError}=await a.admin.from("tt_shifts_scheduled")
  .select("id,employee_id,start_utc,end_utc,status")
  .eq("organization_id",a.org).in("id",ids).order("start_utc",{ascending:false}).limit(100);
 if(shiftError)return json({error:"LEAVE_CANDIDATES_UNAVAILABLE"},503);
 const employeeIds=[...new Set((shifts??[]).map(s=>s.employee_id))];
 const {data:employees,error:employeeError}=await a.admin.from("tt_employees")
  .select("id,display_name").eq("organization_id",a.org).in("id",employeeIds);
 if(employeeError)return json({error:"LEAVE_CANDIDATES_UNAVAILABLE"},503);
 const names=new Map((employees??[]).map(e=>[e.id,e.display_name]));
 return json({shifts:(shifts??[]).map(s=>({...s,employee_name:names.get(s.employee_id)??"Empleado"}))});
}
