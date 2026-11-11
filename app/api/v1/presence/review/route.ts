import {ttActor,readJson,isUuid,json} from "../../../../../lib/time-tracking/server";
import {canAccessEmployeeAttendance} from "../../../../../lib/time-tracking/employee-attendance-access";
export const dynamic="force-dynamic";export const runtime="nodejs";
const DECISIONS=["CONFIRMED","DISPUTED"] as const;
export async function GET(req:Request){
 const u=new URL(req.url);
 const a=await ttActor(req,u.searchParams.get("organizationId"),{mutating:false,need:"manager",rate:["presence-review-list",90]});
 if("error" in a)return a.error;
 const {data,error}=await a.admin.from("tt_presence_shield_evidence")
  .select("id,employee_id,branch_id,result,reason,radius_meters,distance_meters,accuracy_meters,recorded_at_utc")
  .eq("organization_id",a.org).eq("review_status","PENDING")
  .order("created_at",{ascending:false}).limit(75);
 if(error)return json({error:"PRESENCE_REVIEW_INBOX_UNAVAILABLE"},503);
 const permitted=await Promise.all((data??[]).map(async item=>{
  const allowed=await canAccessEmployeeAttendance(a,item.employee_id);
  return allowed?item:null;
 }));
 const visible=permitted.filter((x):x is NonNullable<typeof x>=>x!==null);
 const employeeIds=[...new Set(visible.map(x=>x.employee_id))];
 const {data:people}=employeeIds.length?await a.admin.from("tt_employees")
  .select("id,display_name,user_id").eq("organization_id",a.org).in("id",employeeIds):{data:[]};
 const names=new Map((people??[]).map(p=>[p.id,p]));
 return json({items:visible.map(x=>({...x,employeeName:names.get(x.employee_id)?.display_name??"Empleado",
  self:names.get(x.employee_id)?.user_id===a.userId}))});
}
export async function POST(req:Request){
 const b=await readJson(req,4096);
 if(!b||!isUuid(b.id)||!DECISIONS.includes(b.decision as typeof DECISIONS[number])
  ||(b.decision==="DISPUTED"&&(typeof b.reason!=="string"||b.reason.trim().length<5))
  ||(b.reason!=null&&(typeof b.reason!=="string"||b.reason.length>1500)))
  return json({error:"PRESENCE_REVIEW_INVALID"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"manager",rate:["presence-review",50]});
 if("error" in a)return a.error;
 const {data:record,error:lookupError}=await a.admin.from("tt_presence_shield_evidence")
  .select("id,employee_id,review_status").eq("organization_id",a.org).eq("id",b.id).maybeSingle();
 if(lookupError||!record)return json({error:"PRESENCE_EVIDENCE_NOT_FOUND"},404);
 if(record.review_status!=="PENDING")return json({error:"PRESENCE_ALREADY_REVIEWED"},409);
 if(!await canAccessEmployeeAttendance(a,record.employee_id))return json({error:"FORBIDDEN"},403);
 const {data:employee}=await a.admin.from("tt_employees").select("user_id")
  .eq("organization_id",a.org).eq("id",record.employee_id).maybeSingle();
 if(employee?.user_id===a.userId)return json({error:"PRESENCE_SELF_REVIEW_FORBIDDEN"},403);
 const {data,error}=await a.admin.from("tt_presence_shield_evidence")
  .update({review_status:b.decision,reviewed_at:new Date().toISOString(),
   reviewed_by:a.userId,review_reason:typeof b.reason==="string"?b.reason.trim()||null:null})
  .eq("organization_id",a.org).eq("id",b.id).eq("review_status","PENDING")
  .select("id,review_status").maybeSingle();
 if(error)return json({error:"PRESENCE_REVIEW_FAILED"},409);
 if(!data)return json({error:"PRESENCE_ALREADY_REVIEWED"},409);
 return json({ok:true,status:data.review_status});
}
