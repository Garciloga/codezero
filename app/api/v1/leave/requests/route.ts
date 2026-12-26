import {readEmployeeFirstStart} from "../../../../../lib/hr/employment-window-server";
import { ttActor, readJson, isUuid, json } from "../../../../../lib/time-tracking/server";
import { submitLeave } from "../../../../../lib/leave/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(req:Request) {
  const url=new URL(req.url);
  const a=await ttActor(req,url.searchParams.get("organizationId"),{mutating:false,need:"member",rate:["leave-list",120]});
  if ("error" in a) return a.error;
  const requested=url.searchParams.get("employeeId"), employeeId=requested && requested!=="me" ? requested : a.employeeId;
  if (!isUuid(employeeId)||(!a.isAdmin&&employeeId!==a.employeeId)) return json({error:"NOT_FOUND"},404);
  const firstStart=await readEmployeeFirstStart(a.admin,a.org,employeeId).catch(()=>undefined);
  if(firstStart===undefined)return json({error:"EMPLOYMENT_WINDOW_UNAVAILABLE"},503);
  let query=a.admin.from("leave_requests")
    .select("id,employee_id,policy_id,start_date,end_date,status,net_deductible_units,excluded_dates_breakdown,created_at")
    .eq("tenant_id",a.org).eq("employee_id",employeeId).order("created_at",{ascending:false}).limit(100);
  if(!a.isAdmin&&firstStart)query=query.gte("start_date",firstStart);
  const {data,error}=await query;
  return error?json({error:"LEAVE_READ_FAILED"},503):json({requests:data??[]});
}
export async function POST(req:Request) {
  const body=await readJson(req,20_000);
  if (!body) return json({error:"INVALID_JSON"},400);
  const a=await ttActor(req,body.organizationId,{mutating:true,need:"member",rate:["leave-submit",20]});
  if ("error" in a) return a.error;
  try { return json(await submitLeave(a,body),201); }
  catch(e) { return json({error:(e as Error).message.split(":")[0]},409); }
}
