import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function POST(req:Request){
 const b=await readJson(req,4096);
 if(!b||!isUuid(b.delegationId)||typeof b.reason!=="string"||
  b.reason.trim().length<10||b.reason.trim().length>1000)
  return json({error:"LEAVE_DELEGATION_REVOKE_INVALID"},400);
 const a=await ttActor(req,b.organizationId,{
  mutating:true,need:"manager",rate:["leave-delegation-revoke",30]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_revoke_manager_delegation",{
  t:a.org,delegation:b.delegationId,actor:a.userId,why:b.reason.trim(),
  key_id:typeof b.idempotencyKey==="string"&&isUuid(b.idempotencyKey)
    ?b.idempotencyKey:randomUUID()
 });
 return error?json({error:"LEAVE_DELEGATION_REVOKE_DENIED",detail:error.message.slice(0,150)},409)
  :json({revocation:data});
}
