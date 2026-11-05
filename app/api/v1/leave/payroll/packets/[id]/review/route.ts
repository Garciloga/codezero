// Payroll is intentionally outside Garciloga's current product offering.
function leavePayrollDisabled(){ return true; }
import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";

/** Independent documentary signoff. Never creates a payroll export/payment. */
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 // Payroll is not a Garciloga offering at this time.
 if(leavePayrollDisabled()) return json({error:"MODULE_NOT_OFFERED"},404);

 const {id}=await params;
 const body=await readJson(req,4096);
 if(!body||!isUuid(id)||!["ACKNOWLEDGE_FOR_PAYROLL_REVIEW","RETURN_FOR_REWORK"].includes(String(body.decision))||
  typeof body.reason!=="string"||body.reason.trim().length<10||body.reason.trim().length>2000)
  return json({error:"LEAVE_PACKET_REVIEW_INVALID"},400);
 const a=await ttActor(req,body.organizationId,{
   mutating:true,need:"admin",rate:["leave-payroll-packets-review",30]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_review_payroll_packet",{
  p_tenant:a.org,p_packet:id,p_actor:a.userId,
  p_decision:body.decision,p_reason:body.reason.trim(),
  p_idempotency:typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)
   ?body.idempotencyKey:randomUUID()
 });
 return error?json({error:"LEAVE_PACKET_REVIEW_FAILED",detail:error.message.slice(0,170)},409)
  :json({review:data,payrollAuthorized:false});
}
