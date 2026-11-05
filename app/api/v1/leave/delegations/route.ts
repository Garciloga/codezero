import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"manager",rate:["leave-delegation-list",90]
 });
 if("error" in a)return a.error;
 const [r,m]=await Promise.all([
  a.admin.rpc("leave_list_manager_delegations",{t:a.org,actor:a.userId}),
  a.admin.from("organization_memberships").select("user_id,display_name,role")
   .eq("organization_id",a.org).eq("active",true)
   .in("role",["owner","admin","manager","supervisor"]).limit(300)
 ]);
 if(r.error||m.error)return json({error:"LEAVE_DELEGATIONS_UNAVAILABLE"},503);
 return json({delegations:r.data??[],candidates:m.data??[],
  actorId:a.userId,isAdmin:a.isAdmin});
}
export async function POST(req:Request){
 const b=await readJson(req,4096);
 if(!b||!isUuid(b.delegateId)||typeof b.startsAt!=="string"||
  typeof b.endsAt!=="string"||typeof b.reason!=="string"||
  !Number.isFinite(Date.parse(b.startsAt))||!Number.isFinite(Date.parse(b.endsAt))||
  b.reason.trim().length<10||b.reason.trim().length>1000)
  return json({error:"LEAVE_DELEGATION_INVALID_INPUT"},400);
 const a=await ttActor(req,b.organizationId,{
  mutating:true,need:"manager",rate:["leave-delegation-create",18]
 });
 if("error" in a)return a.error;
 const delegator=typeof b.delegatorId==="string"&&isUuid(b.delegatorId)?b.delegatorId:a.userId;
 const {data,error}=await a.admin.rpc("leave_create_manager_delegation",{
  t:a.org,delegator,delegate:b.delegateId,actor:a.userId,
  start_at:b.startsAt,end_at:b.endsAt,why:b.reason.trim(),
  key_id:typeof b.idempotencyKey==="string"&&isUuid(b.idempotencyKey)
   ?b.idempotencyKey:randomUUID()
 });
 return error?json({error:"LEAVE_DELEGATION_DENIED",detail:error.message.slice(0,160)},409)
  :json({delegation:data,scope:"DIRECT_MANAGER_ONLY"},201);
}
