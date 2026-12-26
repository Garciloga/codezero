import {ttActor,readJson,json,isUuid} from "../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function POST(req:Request) {
 const body=await readJson(req,4096);
 if(!body)return json({error:"INVALID_JSON"},400);
 const a=await ttActor(req,body.organizationId,{mutating:true,need:"admin",rate:["leave-accrual-run",10]});
 if("error" in a)return a.error;
 const batch=body.limit===undefined?100:Number(body.limit);
 if(!Number.isInteger(batch)||batch<1||batch>500)return json({error:"INVALID_ACCRUAL_BATCH"},400);
 if(body.afterAssignment!==undefined&&body.afterAssignment!==null&&!isUuid(body.afterAssignment))
  return json({error:"INVALID_CURSOR"},400);
 const {data,error}=await a.admin.rpc("leave_accrue_mx_anniversaries",{
  p_tenant:a.org,p_actor:a.userId,p_limit:batch,p_after_assignment:body.afterAssignment??null
 });
 return error?json({error:"LEAVE_ACCRUAL_RUN_FAILED",detail:error.message.slice(0,120)},409):
  json({result:data});
}
