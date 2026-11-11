import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";

export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params,b=await readJson(req,4096);
 if(!isUuid(id)||!b||!["APPROVE","REJECT"].includes(String(b.decision))
  ||(b.decision==="REJECT"&&(typeof b.reason!=="string"||b.reason.trim().length<5)))
  return json({error:"OVERTIME_DECISION_INVALID"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"manager",rate:["overtime-review",60]});
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("tt_decide_overtime",{
  p_org:a.org,p_request:id,p_actor:a.userId,p_decision:b.decision,
  p_reason:typeof b.reason==="string"?b.reason.trim().slice(0,1500):null,
  p_key:isUuid(b.idempotencyKey)?b.idempotencyKey:randomUUID()
 });
 return error?json({error:"OVERTIME_REVIEW_FAILED",detail:error.message.slice(0,150)},409):json(data);
}
