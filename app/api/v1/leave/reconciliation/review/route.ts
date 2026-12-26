import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";

/**
 * HR may validate the presence evidence or request correction.
 * This does not approve wages, worked minutes, or a payroll export.
 */
export async function POST(req:Request){
 const body=await readJson(req,4096);
 if(!body||!isUuid(body.reconciliationId)||
    !["VALIDATE_EVIDENCE","RETURN_FOR_CORRECTION"].includes(String(body.decision))||
    typeof body.reason!=="string"||
    body.reason.trim().length<6||body.reason.trim().length>2000)
  return json({error:"LEAVE_REVIEW_INVALID_INPUT"},400);
 const a=await ttActor(req,body.organizationId,{
   mutating:true,need:"admin",rate:["leave-hr-review",40]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_review_reconciliation",{
  p_tenant:a.org,p_reconciliation:body.reconciliationId,p_actor:a.userId,
  p_decision:body.decision,p_reason:body.reason.trim(),
  p_idempotency:typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)
   ?body.idempotencyKey:randomUUID()
 });
 return error?json({error:"LEAVE_REVIEW_FAILED",detail:error.message.slice(0,150)},409)
  :json({result:data,changesToPayroll:false});
}
