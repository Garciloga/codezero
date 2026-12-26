import {ttActor,readJson,json,isUuid} from "../../../../../lib/time-tracking/server";
import {readEmployeeFirstStart} from "../../../../../lib/hr/employment-window-server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const isDate=(s:unknown):s is string=>{if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false; const ms=Date.parse(s+"T00:00:00Z");return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===s;};
export async function GET(req:Request){
 const u=new URL(req.url);
 const a=await ttActor(req,u.searchParams.get("organizationId"),{mutating:false,need:"member",rate:["leave-assignments",100]});
 if("error" in a) return a.error;
 const requested=u.searchParams.get("employeeId");
 const employeeId=requested&&requested!=="me"?requested:a.employeeId;
 if(!isUuid(employeeId)||(!a.isAdmin&&employeeId!==a.employeeId))return json({error:"NOT_FOUND"},404);
 const firstStart=await readEmployeeFirstStart(a.admin,a.org,employeeId).catch(()=>undefined);
 if(firstStart===undefined)return json({error:"EMPLOYMENT_WINDOW_UNAVAILABLE"},503);
 const {data,error}=await a.admin.from("employee_time_off_policy_assignments")
  .select("id,employee_id,policy_id,effective_from,effective_to,created_at")
  .eq("tenant_id",a.org).eq("employee_id",employeeId)
  .order("effective_from",{ascending:false}).limit(200);
 return error?json({error:"LEAVE_ASSIGNMENTS_UNAVAILABLE"},503):
  json({assignments:(data??[]).filter(r=>!firstStart||!r.effective_to||r.effective_to>=firstStart)
    .map(r=>({...r,effective_from:firstStart&&r.effective_from<firstStart?firstStart:r.effective_from}))});
}
export async function POST(req:Request){
 const b=await readJson(req,4096);
 if(!b)return json({error:"INVALID_JSON"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"admin",rate:["leave-assign-policy",40]});
 if("error" in a)return a.error;
 if(!isUuid(b.employeeId)||!isUuid(b.policyId)||!isDate(b.effectiveFrom)||
  (b.effectiveTo!==undefined&&b.effectiveTo!==null&&!isDate(b.effectiveTo)))
 return json({error:"INVALID_ASSIGNMENT"},400);
 const firstStart=await readEmployeeFirstStart(a.admin,a.org,b.employeeId).catch(()=>undefined);
 if(firstStart===undefined)return json({error:"EMPLOYMENT_WINDOW_UNAVAILABLE"},503);
 if(firstStart&&b.effectiveFrom<firstStart)return json({error:"ASSIGNMENT_BEFORE_CONTRACT_START"},409);
 const {data,error}=await a.admin.rpc("leave_assign_policy",{
  p_tenant:a.org,p_employee:b.employeeId,p_policy:b.policyId,
  p_actor:a.userId,p_effective:b.effectiveFrom,p_ends:b.effectiveTo??null
 });
 return error?json({error:"LEAVE_ASSIGNMENT_FAILED",detail:error.message.slice(0,120)},409):
  json({assignmentId:data},201);
}
