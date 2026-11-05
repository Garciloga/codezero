import { ttActor, json } from "../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(req:Request) {
 const org=new URL(req.url).searchParams.get("organizationId");
 const a=await ttActor(req,org,{mutating:false,need:"manager",rate:["leave-team",100]});
 if ("error" in a) return a.error;
 const {data,error}=await a.admin.from("leave_requests")
  .select("id,employee_id,policy_id,start_date,end_date,net_deductible_units,status,employee_reason,created_at")
  .eq("tenant_id",a.org).eq("status","PENDING_APPROVAL")
  .order("created_at",{ascending:true}).limit(200);
 if (error) return json({error:"LEAVE_READ_FAILED"},503);
 const ids=[...new Set((data??[]).map(x=>x.employee_id))];
 const {data:employees,error:empError}=ids.length?await a.admin.from("tt_employees")
  .select("id,display_name,department_id").eq("organization_id",a.org).in("id",ids)
  :{data:[],error:null};
 if(empError) return json({error:"LEAVE_EMPLOYEES_UNAVAILABLE"},503);
 const names=new Map((employees??[]).map(e=>[e.id,e.display_name]));
 return json({requests:(data??[]).map(r=>({...r,employeeName:names.get(r.employee_id)??"Empleado"}))});
}
