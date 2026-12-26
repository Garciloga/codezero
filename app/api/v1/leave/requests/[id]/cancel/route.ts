import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 const body=await readJson(req,4096);
 if(!body||!isUuid(id)||typeof body.reason!=="string"||!body.reason.trim())
  return json({error:"LEAVE_CANCELLATION_REASON_REQUIRED"},400);
 const a=await ttActor(req,body.organizationId,{mutating:true,need:"member",rate:["leave-cancel",40]});
 if("error" in a)return a.error;
 const {data:leave,error:lookupError}=await a.admin.from("leave_requests")
  .select("id,employee_id,status,start_date")
  .eq("tenant_id",a.org).eq("id",id).maybeSingle();
 if(lookupError||!leave)return json({error:"NOT_FOUND"},404);
 if(a.employeeId!==leave.employee_id&&!a.isAdmin)return json({error:"FORBIDDEN"},403);
 const {data,error}=await a.admin.rpc("leave_cancel_request",{
  p_tenant:a.org,p_request:id,p_actor:a.userId,
  p_reason:body.reason.trim().slice(0,1000),
  p_idempotency:typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)
    ?body.idempotencyKey:randomUUID()
 });
 return error?json({error:"LEAVE_CANCELLATION_FAILED",detail:error.message.slice(0,120)},409):json(data);
}
