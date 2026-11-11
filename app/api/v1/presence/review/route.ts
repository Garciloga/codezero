import {ttActor,readJson,isUuid,json,calculateAndPersist} from "../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"manager",rate:["presence-inbox",60]});
 if("error" in a)return a.error;
 let employees:string[]|null=null;
 if(!a.isAdmin){
  const {data:reports,error}=await a.admin.from("organization_memberships").select("user_id")
    .eq("organization_id",a.org).eq("reports_to",a.userId).eq("active",true).limit(500);
  if(error)return json({error:"PRESENCE_TEAM_UNAVAILABLE"},503);
  const users=(reports??[]).map(x=>x.user_id);
  if(!users.length)return json({requests:[]});
  const {data:managed,error:employeeError}=await a.admin.from("tt_employees").select("id")
   .eq("organization_id",a.org).in("user_id",users).eq("active",true).limit(500);
  if(employeeError)return json({error:"PRESENCE_TEAM_UNAVAILABLE"},503);
  employees=(managed??[]).map(x=>x.id);
  if(!employees.length)return json({requests:[]});
 }
 let q=a.admin.from("tt_presence_checks")
   .select("id,employee_id,branch_id,created_at,recorded_at_utc,accuracy_meters,distance_meters,reason,status")
   .eq("organization_id",a.org).eq("status","PENDING_REVIEW")
   .order("created_at",{ascending:false}).limit(100);
 if(employees)q=q.in("employee_id",employees);
 const {data,error}=await q;
 if(error)return json({error:"PRESENCE_INBOX_UNAVAILABLE"},503);
 const ids=[...new Set((data??[]).map(x=>x.employee_id))];
 const {data:names,error:namesError}=ids.length?await a.admin.from("tt_employees")
   .select("id,display_name").eq("organization_id",a.org).in("id",ids):
   {data:[] as {id:string;display_name:string}[],error:null};
 if(namesError)return json({error:"PRESENCE_INBOX_UNAVAILABLE"},503);
 const byId=new Map((names??[]).map(x=>[x.id,x.display_name]));
 return json({requests:(data??[]).map(x=>({...x,employeeName:byId.get(x.employee_id)??"Empleado"}))});
}
export async function POST(req:Request){
 const b=await readJson(req,4096);
 if(!b||!isUuid(b.checkId)||!["APPROVE_EXCEPTION","REJECT_EXCEPTION"].includes(String(b.action))
  ||typeof b.comment!=="string"||b.comment.trim().length<10||b.comment.trim().length>500)
   return json({error:"PRESENCE_REVIEW_INVALID"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"manager",rate:["presence-review",40]});
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("tt_presence_review_decide",{
  p_org:a.org,p_check:b.checkId,p_actor:a.userId,p_action:b.action,p_comment:b.comment.trim()
 });
 if(error)return json({error:"PRESENCE_REVIEW_FAILED",detail:error.message.slice(0,100)},409);
 let recalculationPending=false;
 if(data?.status==="EXCEPTION_APPROVED"){
  // The review decision is committed first. Recalculate only open attendance
  // periods, and never retroactively alter a locked payroll period.
  const {data:check,error:checkError}=await a.admin.from("tt_presence_checks")
    .select("work_session_id").eq("organization_id",a.org).eq("id",b.checkId).maybeSingle();
  if(checkError||!check?.work_session_id)recalculationPending=true;
  else{
   const {data:session,error:sessionError}=await a.admin.from("tt_work_sessions")
    .select("state,period_id").eq("organization_id",a.org).eq("id",check.work_session_id).maybeSingle();
   if(sessionError||!session)recalculationPending=true;
   else if(session.state==="COMPLETED"||session.state==="AUTO_CLOSED_ANOMALY"){
    const {data:period,error:periodError}=session.period_id?
      await a.admin.from("tt_payroll_periods").select("status")
       .eq("organization_id",a.org).eq("id",session.period_id).maybeSingle():
      {data:null,error:null};
    if(periodError||period&& !["OPEN","IN_REVIEW"].includes(period.status))
      recalculationPending=true;
    else try{await calculateAndPersist(a.admin,a.org,check.work_session_id,a.userId);}
      catch{recalculationPending=true;}
   }
  }
 }
 return json({...data,recalculationPending});
}
