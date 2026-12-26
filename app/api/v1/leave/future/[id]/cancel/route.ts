import {ttActor,readJson,isUuid,json} from "../../../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 const body=await readJson(req,4096);
 if(!body||!isUuid(id)||typeof body.reason!=="string"||!body.reason.trim())
  return json({error:"INVALID_FUTURE_CANCELLATION"},400);
 const a=await ttActor(req,body.organizationId,{mutating:true,need:"member",rate:["leave-future-cancel",40]});
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_cancel_future_reservation",{
  p_tenant:a.org,p_reservation:id,p_actor:a.userId,p_reason:body.reason.trim().slice(0,1000)
 });
 return error?json({error:"LEAVE_FUTURE_CANCEL_FAILED",detail:error.message.slice(0,120)},409)
   :json({reservationId:data,status:"CANCELLED"});
}
