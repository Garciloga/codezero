// Payroll is intentionally outside Garciloga's current product offering.
function leavePayrollDisabled(){ return true; }
import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";

/** Documentary packages only: NOT payroll export or payment authorization. */
export async function GET(req:Request){
 // Product decision: payroll is not offered. Keep internal implementation dormant.
 if(leavePayrollDisabled()) return json({error:"MODULE_NOT_OFFERED"},404);

 const u=new URL(req.url);
 const a=await ttActor(req,u.searchParams.get("organizationId"),{
  mutating:false,need:"admin",rate:["leave-payroll-packets-read",100]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_list_payroll_packets",{
   p_tenant:a.org,p_actor:a.userId,p_limit:50
 });
 if(error)return json({error:"LEAVE_PACKETS_UNAVAILABLE"},503);
 const {data:membership,error:memberError}=await a.admin.from("organization_memberships")
  .select("role,active").eq("organization_id",a.org).eq("user_id",a.userId).maybeSingle();
 if(memberError)return json({error:"LEAVE_PACKETS_PERMISSIONS_UNAVAILABLE"},503);
 return json({packets:data??[],actorId:a.userId,
  canAttest:membership?.role==="owner"&&membership?.active===true,
  payrollAuthorized:false,exportAuthorized:false});
}
export async function POST(req:Request){
 // Product decision: payroll is not offered. Keep internal implementation dormant.
 if(leavePayrollDisabled()) return json({error:"MODULE_NOT_OFFERED"},404);

 const body=await readJson(req,8_192);
 if(!body||!isUuid(body.periodId)||!Array.isArray(body.draftIds)||
   body.draftIds.length<1||body.draftIds.length>50||
   !body.draftIds.every(isUuid)||new Set(body.draftIds).size!==body.draftIds.length)
  return json({error:"LEAVE_PACKET_INVALID_SELECTION"},400);
 const a=await ttActor(req,body.organizationId,{
   mutating:true,need:"admin",rate:["leave-payroll-packets-create",30]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_build_payroll_packet",{
  p_tenant:a.org,p_period:body.periodId,p_actor:a.userId,
  p_draft_ids:body.draftIds,
  p_idempotency:typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)
    ?body.idempotencyKey:randomUUID()
 });
 return error?json({error:"LEAVE_PACKET_CREATE_FAILED",detail:error.message.slice(0,160)},409)
  :json({packet:data,payrollAuthorized:false},201);
}
