import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json} from "../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"admin",rate:["leave-shift-alert-list",75]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_list_shift_change_alerts",{
  t:a.org,actor:a.userId,max_rows:100
 });
 return error?json({error:"LEAVE_SHIFT_ALERTS_UNAVAILABLE"},503):
  json({alerts:data??[],automaticLeaveRecalculation:false});
}
export async function POST(req:Request){
 const body=await readJson(req,4096);
 if(!body||typeof body.mode!=="string")
  return json({error:"LEAVE_SHIFT_CHANGE_INVALID"},400);
 const a=await ttActor(req,body.organizationId,{
  mutating:true,need:"admin",rate:["leave-shift-alert-action",30]
 });
 if("error" in a)return a.error;
 const idempotencyKey=typeof body.idempotencyKey==="string"&&isUuid(body.idempotencyKey)
  ?body.idempotencyKey:randomUUID();
 if(body.mode==="PROPOSE"){
  if(!isUuid(body.requestId)||!isUuid(body.shiftId)||
   typeof body.startUtc!=="string"||typeof body.endUtc!=="string"||
   !Number.isFinite(Date.parse(body.startUtc))||!Number.isFinite(Date.parse(body.endUtc))||
   typeof body.breakMinutes!=="number"||!Number.isInteger(body.breakMinutes)||typeof body.reason!=="string"||
   body.reason.trim().length<10||body.reason.trim().length>1000)
   return json({error:"LEAVE_SHIFT_PROPOSAL_INVALID"},400);
  const {data,error}=await a.admin.rpc("leave_propose_locked_shift_change",{
   t:a.org,request_id_input:body.requestId,shift_input:body.shiftId,actor:a.userId,
   start_at:body.startUtc,end_at:body.endUtc,break_minutes:body.breakMinutes,
   why:body.reason.trim(),key_id:idempotencyKey
  });
  return error?json({error:"LEAVE_SHIFT_PROPOSAL_DENIED",detail:error.message.slice(0,140)},409):
   json({proposal:data,shiftChanged:false,ledgerChanged:false},201);
 }
 if(body.mode==="REVIEW"){
  if(!isUuid(body.alertId)||!["ACKNOWLEDGED_FOR_MANUAL_REVIEW","ESCALATED_FOR_CORRECTION"].includes(String(body.decision))||
   typeof body.reason!=="string"||body.reason.trim().length<10||body.reason.trim().length>2000)
   return json({error:"LEAVE_SHIFT_REVIEW_INVALID"},400);
  const {data,error}=await a.admin.rpc("leave_review_shift_change",{
   t:a.org,alert:body.alertId,actor:a.userId,
   decision:body.decision,why:body.reason.trim(),key_id:idempotencyKey
  });
  return error?json({error:"LEAVE_SHIFT_REVIEW_DENIED",detail:error.message.slice(0,140)},409):
   json({review:data,shiftChanged:false,ledgerChanged:false});
 }
 return json({error:"LEAVE_SHIFT_CHANGE_MODE_UNSUPPORTED"},400);
}
