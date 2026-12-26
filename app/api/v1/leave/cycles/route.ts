import {ttActor,isUuid,json} from "../../../../../lib/time-tracking/server";
import {dateInZone} from "../../../../../lib/leave/engine";
import {loadLeaveCycleSummary} from "../../../../../lib/leave/cycles-server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
/** Read-only historical cycles: employee sees only their own, HR admins can inspect their tenant. */
export async function GET(req:Request){
 const q=new URL(req.url).searchParams;
 const a=await ttActor(req,q.get("organizationId"),{mutating:false,need:"member",rate:["leave-cycles",90]});
 if("error" in a)return a.error;
 const chosen=q.get("employeeId");
 const employeeId=chosen&&chosen!=="me"?chosen:a.employeeId;
 if(!isUuid(employeeId)||(!a.isAdmin&&employeeId!==a.employeeId))return json({error:"NOT_FOUND"},404);
 const policyId=q.get("policyId");
 if(policyId!==null&&!isUuid(policyId))return json({error:"INVALID_POLICY_ID"},400);
 const {data:employee,error:employeeError}=await a.admin.from("tt_employees")
  .select("timezone").eq("organization_id",a.org).eq("id",employeeId).maybeSingle();
 if(employeeError||!employee)return json({error:"NOT_FOUND"},404);
 const {data:settings}=await a.admin.from("tt_organization_settings")
  .select("default_timezone").eq("organization_id",a.org).maybeSingle();
 let today:string;
 try{today=dateInZone(new Date().toISOString(),employee.timezone||settings?.default_timezone||"America/Mexico_City");}
 catch{return json({error:"EMPLOYEE_TIMEZONE_INVALID"},503);}
 const month=q.get("month")||today.slice(0,7);
 try{
  const result=await loadLeaveCycleSummary({admin:a.admin,org:a.org,employeeId,month,today,policyId});
  return json(result);
 }catch(e){
  const code=(e as Error).message;
  if(code==="INVALID_CYCLE_MONTH")return json({error:code},400);
  return json({error:code==="CYCLE_HISTORY_TOO_LARGE"?code:"LEAVE_CYCLES_UNAVAILABLE"},503);
 }
}
