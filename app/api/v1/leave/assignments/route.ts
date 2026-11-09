import {ttActor,readJson,json,isUuid} from "../../../../../lib/time-tracking/server";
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
 const {data,error}=await a.admin.from("employee_time_off_policy_assignments")
  .select("id,employee_id,policy_id,effective_from,effective_to,created_at")
  .eq("tenant_id",a.org).eq("employee_id",employeeId)
  .order("effective_from",{ascending:false}).limit(200);
 return error?json({error:"LEAVE_ASSIGNMENTS_UNAVAILABLE"},503):json({assignments:data??[]});
}
export async function POST(req:Request){
 const b=await readJson(req,4096);
 if(!b)return json({error:"INVALID_JSON"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"admin",rate:["leave-assign-policy",40]});
 if("error" in a)return a.error;
 if(!isUuid(b.employeeId)||!isUuid(b.policyId)||!isDate(b.effectiveFrom)||
  (b.effectiveTo!==undefined&&b.effectiveTo!==null&&!isDate(b.effectiveTo)))
 return json({error:"INVALID_ASSIGNMENT"},400);
 const [{data:earliest,error:contractError},{data:employment,error:employeeError}]=await Promise.all([
  a.admin.from("hr_employee_contracts").select("started_on")
   .eq("organization_id",a.org).eq("tt_employee_id",b.employeeId)
   .order("started_on",{ascending:true}).limit(1).maybeSingle(),
  a.admin.from("tt_employees").select("hired_on")
   .eq("organization_id",a.org).eq("id",b.employeeId).maybeSingle()
 ]);
 if(contractError||employeeError||!employment)return json({error:"EMPLOYMENT_WINDOW_UNAVAILABLE"},503);
 const firstStart=earliest?.started_on??employment.hired_on;
 if(firstStart&&b.effectiveFrom<firstStart)return json({error:"ASSIGNMENT_BEFORE_CONTRACT_START"},409);
 const {data,error}=await a.admin.rpc("leave_assign_policy",{
  p_tenant:a.org,p_employee:b.employeeId,p_policy:b.policyId,
  p_actor:a.userId,p_effective:b.effectiveFrom,p_ends:b.effectiveTo??null
 });
 return error?json({error:"LEAVE_ASSIGNMENT_FAILED",detail:error.message.slice(0,120)},409):
  json({assignmentId:data},201);
}
