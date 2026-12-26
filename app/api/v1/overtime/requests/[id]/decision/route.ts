import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json,calculateAndPersist} from "../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";

export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params,b=await readJson(req,4096);
 if(!isUuid(id)||!b||!["APPROVE","REJECT"].includes(String(b.decision))
  ||(b.decision==="REJECT"&&(typeof b.reason!=="string"||b.reason.trim().length<5)))
  return json({error:"OVERTIME_DECISION_INVALID"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"manager",rate:["overtime-review",60]});
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("tt_decide_overtime",{
  p_org:a.org,p_request:id,p_actor:a.userId,p_decision:b.decision,
  p_reason:typeof b.reason==="string"?b.reason.trim().slice(0,1500):null,
  p_key:isUuid(b.idempotencyKey)?b.idempotencyKey:randomUUID()
 });
 if(error)return json({error:"OVERTIME_REVIEW_FAILED",detail:error.message.slice(0,150)},409);
 // A final authorization can arrive after the employee clocked out. Recalculate
 // completed sessions so the preapproval budget is reflected in the timecard.
 // A failed recalculation never rolls back or disguises the recorded decision.
 let recalculationPending=false;
 if(data?.status==="APPROVED"){
  const {data:requestRow,error:requestError}=await a.admin.from("tt_overtime_requests")
   .select("employee_id,work_date_local").eq("organization_id",a.org).eq("id",id).maybeSingle();
  if(requestError||!requestRow)recalculationPending=true;
  else{
   const {data:sessions,error:sessionError}=await a.admin.from("tt_work_sessions")
    .select("id").eq("organization_id",a.org).eq("employee_id",requestRow.employee_id)
    .eq("work_date_local",requestRow.work_date_local)
    .in("state",["COMPLETED","AUTO_CLOSED_ANOMALY"]).limit(21);
   if(sessionError||!sessions||sessions.length>20)recalculationPending=true;
   else for(const session of sessions){
    try{await calculateAndPersist(a.admin,a.org,session.id,a.userId);}
    catch{recalculationPending=true;}
   }
  }
 }
 return json({...data,recalculationPending});
}
