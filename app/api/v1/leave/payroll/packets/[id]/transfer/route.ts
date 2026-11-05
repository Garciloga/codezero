// Payroll is intentionally outside Garciloga's current product offering.
function leavePayrollDisabled(){ return true; }
import {ttActor,isUuid,json} from "../../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";

/** Read-only owner document attestation. Never transmits to any provider. */
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 // Payroll is not a Garciloga offering at this time.
 if(leavePayrollDisabled()) return json({error:"MODULE_NOT_OFFERED"},404);

 const {id}=await params;
 const u=new URL(req.url);
 if(!isUuid(id))return json({error:"INVALID_PACKET_ID"},400);
 const a=await ttActor(req,u.searchParams.get("organizationId"),{
  mutating:false,need:"admin",rate:["leave-transfer-document-read",50]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_read_payroll_document_transfer",{
  t:a.org,p:id,a:a.userId
 });
 return error?json({error:"LEAVE_TRANSFER_DOCUMENT_DENIED",detail:error.message.slice(0,140)},403):
  json({transfer:data,payrollAuthorized:false,exportAuthorized:false,transferExecuted:false});
}
