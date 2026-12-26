import {randomUUID} from "node:crypto";
import {ttActor,readJson,isUuid,json,loadEmployeeContext} from "../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";

const validDate=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&
  !Number.isNaN(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;

export async function GET(req:Request){
 const url=new URL(req.url),inbox=url.searchParams.get("inbox")==="1";
 const a=await ttActor(req,url.searchParams.get("organizationId"),{
  mutating:false,need:inbox?"manager":"member",rate:["overtime-requests",120]});
 if("error" in a)return a.error;
 if(inbox){
  const {data,error}=await a.admin.rpc("tt_overtime_inbox",{t:a.org,a:a.userId,max_rows:150});
  return error?json({error:"OVERTIME_INBOX_UNAVAILABLE"},503):json({requests:data??[]});
 }
 if(!a.employeeId)return json({requests:[]});
 const {data,error}=await a.admin.from("tt_overtime_requests")
  .select("id,work_date_local,requested_minutes,reason,status,created_at")
  .eq("organization_id",a.org).eq("employee_id",a.employeeId)
  .eq("requester_actor_id",a.userId).order("created_at",{ascending:false}).limit(50);
 return error?json({error:"OVERTIME_REQUESTS_UNAVAILABLE"},503):json({requests:data??[]});
}

export async function POST(req:Request){
 const b=await readJson(req,4096);
 if(!b||!validDate(b.workDate)||typeof b.minutes!=="number"||!Number.isInteger(b.minutes)||Number(b.minutes)<1||Number(b.minutes)>720
  ||typeof b.reason!=="string"||b.reason.trim().length<5||b.reason.trim().length>1500)
  return json({error:"OVERTIME_REQUEST_INVALID"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"member",rate:["overtime-submit",25]});
 if("error" in a)return a.error;
 if(!a.employeeId)return json({error:"OVERTIME_EMPLOYEE_UNAVAILABLE"},403);
 const employment=await loadEmployeeContext(a.admin,a.org,a.employeeId,b.workDate);
 if(!employment)return json({error:"OVERTIME_OUTSIDE_EMPLOYMENT"},403);
 const {data,error}=await a.admin.rpc("tt_submit_overtime",{
  p_org:a.org,p_actor:a.userId,p_employee:a.employeeId,p_day:b.workDate,
  p_minutes:b.minutes,p_reason:b.reason.trim(),
  p_key:isUuid(b.idempotencyKey)?b.idempotencyKey:randomUUID()
 });
 return error?json({error:"OVERTIME_SUBMIT_FAILED",detail:error.message.slice(0,150)},409):json(data,201);
}
