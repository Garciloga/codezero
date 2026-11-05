// Payroll is intentionally outside Garciloga's current product offering.
function leavePayrollDisabled(){ return true; }
import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";

/** Owner attests integrity of classified evidence ONLY; no wages, exports or payments. */
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 // Payroll is not a Garciloga offering at this time.
 if(leavePayrollDisabled()) return json({error:"MODULE_NOT_OFFERED"},404);

 const {id}=await params;
 const body=await readJson(req,4096);
 if(!body||!isUuid(id)||typeof body.reason!=="string"||
  body.reason.trim().length<12||body.reason.trim().length>2000)
  return json({error:"INVALID_TRANSFER_ATTESTATION"},400);
 const a=await ttActor(req,body.organizationId,{
  mutating:true,need:"admin",rate:["leave-transfer-owner-attest",20]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_attest_payroll_document_transfer",{
  t:a.org,p:id,a:a.userId,reason:body.reason.trim(),
  key_id:typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)
   ?body.idempotencyKey:randomUUID()
 });
 return error?json({error:"LEAVE_TRANSFER_ATTESTATION_DENIED",detail:error.message.slice(0,170)},409):
  json({attestation:data,payrollAuthorized:false,exportAuthorized:false,transferExecuted:false},201);
}
