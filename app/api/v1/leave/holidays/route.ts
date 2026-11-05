import {ttActor,readJson,json} from "../../../../../../lib/time-tracking/server";
export const runtime="nodejs";export const dynamic="force-dynamic";

export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"member",rate:["leave-holiday-list",90]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_list_holiday_calendars",{
  p_tenant:a.org,p_actor:a.userId
 });
 return error?json({error:"LEAVE_HOLIDAY_CALENDARS_UNAVAILABLE"},503)
  :json({calendars:data??[]});
}
export async function POST(req:Request){
 const body=await readJson(req,32_000);
 if(!body||typeof body.countryCode!=="string"||typeof body.name!=="string"
 ||(body.regionCode!==undefined&&body.regionCode!==null&&typeof body.regionCode!=="string")
 ||!Array.isArray(body.holidays)||typeof body.reason!=="string")
  return json({error:"INVALID_HOLIDAY_CALENDAR"},400);
 const a=await ttActor(req,body.organizationId,{
  mutating:true,need:"admin",rate:["leave-holiday-publish",12]
 });
 if("error" in a)return a.error;
 const {data,error}=await a.admin.rpc("leave_publish_holiday_calendar",{
  p_tenant:a.org,p_actor:a.userId,p_country:body.countryCode.trim().toUpperCase(),
  p_region:typeof body.regionCode==="string"?body.regionCode.trim().toUpperCase():null,
  p_name:body.name.trim(),p_holidays:body.holidays,p_reason:body.reason.trim()
 });
 return error?json({error:"LEAVE_HOLIDAY_PUBLISH_DENIED",detail:error.message.slice(0,140)},409):
  json({published:data,paidPayroll:false},201);
}
