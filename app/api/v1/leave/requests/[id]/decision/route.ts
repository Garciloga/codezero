import { randomUUID } from "node:crypto";
import { ttActor, readJson, isUuid, json } from "../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const body=await readJson(req,4096);
  if (!body||!isUuid(id)) return json({error:"INVALID_REQUEST"},400);
  const a=await ttActor(req,body.organizationId,{mutating:true,need:"manager",rate:["leave-decision",60]});
  if ("error" in a) return a.error;
  if (!["APPROVED","REJECTED","CANCELLED","INTERRUPTED_BY_SICK_LEAVE"].includes(String(body.decision))) return json({error:"INVALID_DECISION"},400);
  const {data:leave,error:requestError}=await a.admin.from("leave_requests")
    .select("id,employee_id,policy_id,status").eq("tenant_id",a.org).eq("id",id).maybeSingle();
  if (requestError||!leave) return json({error:"NOT_FOUND"},404);
  if (a.employeeId===leave.employee_id) return json({error:"SELF_APPROVAL_FORBIDDEN"},403);
  const reason=typeof body.reason==="string"?body.reason.trim().slice(0,1000):null;
  const {data,error}=await a.admin.rpc("leave_decide_request",{
    p_tenant:a.org,p_request:id,p_actor:a.userId,p_decision:body.decision,
    p_reason:reason,p_idempotency:typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)?body.idempotencyKey:randomUUID()
  });
  return error?json({error:"LEAVE_DECISION_FAILED",detail:error.message.slice(0,100)},409):json({requestId:id,status:data});
}
