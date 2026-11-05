// Payroll is intentionally outside Garciloga's current product offering.
function leavePayrollDisabled(){ return true; }
import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 // Payroll is not a Garciloga offering at this time.
 if(leavePayrollDisabled()) return json({error:"MODULE_NOT_OFFERED"},404);

 const {id}=await params;
 const body=await readJson(req,4096);
 if(!body||!isUuid(id)||!isUuid(body.draftId)||!isUuid(body.conceptId))
  return json({error:"INVALID_PACKET_CONCEPT_ASSIGNMENT"},400);
 const a=await ttActor(req,body.organizationId,{
  mutating:true,need:"admin",rate:["leave-concept-map",40]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_map_payroll_concept",{
  t:a.org,p:id,d:body.draftId,c:body.conceptId,a:a.userId,
  key_id:typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)
   ?body.idempotencyKey:randomUUID()
 });
 return error?json({error:"LEAVE_CONCEPT_MAPPING_FAILED",detail:error.message.slice(0,150)},409):
  json({assignmentId:data,payrollAuthorized:false,exportAuthorized:false},201);
}
