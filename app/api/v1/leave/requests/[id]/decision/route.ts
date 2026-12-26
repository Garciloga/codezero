import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";

export async function POST(req:Request,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const body=await readJson(req,4096);
  if(!body||!isUuid(id)||!["APPROVED","REJECTED"].includes(String(body.decision)))
    return json({error:"INVALID_APPROVAL_DECISION"},400);
  const a=await ttActor(req,body.organizationId,{mutating:true,need:"manager",rate:["leave-decision",60]});
  if("error" in a)return a.error;
  const {data:leave,error:lookupError}=await a.admin.from("leave_requests")
    .select("id,employee_id,status").eq("tenant_id",a.org).eq("id",id).maybeSingle();
  if(lookupError||!leave)return json({error:"NOT_FOUND"},404);
  if(a.employeeId===leave.employee_id)return json({error:"SELF_APPROVAL_FORBIDDEN"},403);
  const reason=typeof body.reason==="string"?body.reason.trim().slice(0,1000):null;
  const {data,error}=await a.admin.rpc("leave_advance_approval",{
    p_tenant:a.org,p_request:id,p_actor:a.userId,
    p_action:body.decision==="APPROVED"?"APPROVE":"REJECT",
    p_reason:reason,
    p_idempotency:typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)
      ?body.idempotencyKey:randomUUID()
  });
  return error?json({error:"LEAVE_APPROVAL_FAILED",detail:error.message.slice(0,120)},409)
    :json(data);
}
