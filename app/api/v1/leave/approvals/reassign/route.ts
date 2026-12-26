import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";

/** HR admin only: pending requests stranded by changed reporting lines. */
export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"admin",rate:["leave-manager-reassignment-list",100]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_list_stale_manager_approval_steps",{
  t:a.org,a:a.userId,max_rows:100
 });
 return error?json({error:"LEAVE_REASSIGNMENT_LIST_UNAVAILABLE"},503):
  json({items:data??[]});
}

/** Reassignment never changes prior decisions or books leave. */
export async function POST(req:Request){
 const body=await readJson(req,4096);
 if(!body||!isUuid(body.requestId)||typeof body.reason!=="string"||
  body.reason.trim().length<10||body.reason.trim().length>1000)
  return json({error:"LEAVE_REASSIGNMENT_INVALID_INPUT"},400);
 const a=await ttActor(req,body.organizationId,{
  mutating:true,need:"admin",rate:["leave-manager-reassignment-write",30]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_reassign_pending_manager",{
  p_tenant:a.org,p_request:body.requestId,p_actor:a.userId,
  p_reason:body.reason.trim(),
  p_idempotency:typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)
    ?body.idempotencyKey:randomUUID()
 });
 return error?json({error:"LEAVE_REASSIGNMENT_DENIED",detail:error.message.slice(0,140)},409)
  :json({reassignment:data,noApprovalGranted:true});
}
