import {ttActor,readJson,isUuid,json,calculateAndPersist} from "../../../../../lib/time-tracking/server";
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
 // A confirmed exception can unlock recalculation of an OPEN attendance
 // period; a closed payroll period is never silently mutated by this action.
 let recalculationPending=false;
 if(data.review_status==="CONFIRMED"){
  const {data:proof,error:proofError}=await a.admin.from("tt_presence_shield_evidence")
   .select("employee_id,client_punch_id").eq("organization_id",a.org).eq("id",data.id).maybeSingle();
  if(proofError||!proof)recalculationPending=true;
  else{
   const {data:punch,error:punchError}=await a.admin.from("tt_time_punches_raw")
    .select("work_session_id").eq("organization_id",a.org)
    .eq("employee_id",proof.employee_id).eq("client_punch_id",proof.client_punch_id)
    .eq("verdict","ACCEPTED").maybeSingle();
   if(punchError||!punch?.work_session_id)recalculationPending=true;
   else{
    const {data:session,error:sessionError}=await a.admin.from("tt_work_sessions")
     .select("id,state,period_id").eq("organization_id",a.org)
     .eq("id",punch.work_session_id).maybeSingle();
    if(sessionError||!session)recalculationPending=true;
    else if(session.state==="COMPLETED"||session.state==="AUTO_CLOSED_ANOMALY"){
     const {data:period,error:periodError}=session.period_id?
       await a.admin.from("tt_payroll_periods").select("status")
        .eq("organization_id",a.org).eq("id",session.period_id).maybeSingle():
       {data:null,error:null};
     if(periodError||period&& !["OPEN","IN_REVIEW"].includes(period.status)){
      recalculationPending=true;
     }else{
      try{await calculateAndPersist(a.admin,a.org,session.id,a.userId);}
      catch{recalculationPending=true;}
     }
    }
   }
  }
 }
 return json({ok:true,status:data.review_status,recalculationPending});
}
