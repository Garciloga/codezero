import {ttActor,readJson,json,isUuid} from "../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const b=await readJson(req,4096);
 const {id}=await params;
 if(!b||!isUuid(id)||typeof b.effectiveTo!=="string"||
   !/^\d{4}-\d{2}-\d{2}$/.test(b.effectiveTo))return json({error:"INVALID_ASSIGNMENT_END"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"admin",rate:["leave-end-policy",40]});
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_end_policy_assignment",{
  p_tenant:a.org,p_assignment:id,p_actor:a.userId,p_end:b.effectiveTo
 });
 return error?json({error:"LEAVE_ASSIGNMENT_END_FAILED",detail:error.message.slice(0,120)},409):
  json({assignmentId:data,effectiveTo:b.effectiveTo});
}
