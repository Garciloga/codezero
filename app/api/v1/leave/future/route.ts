import {ttActor,readJson,isUuid,json} from "../../../../../lib/time-tracking/server";
import {queueFutureLeave} from "../../../../../lib/leave/server";
export const dynamic="force-dynamic";export const runtime="nodejs";

export async function GET(req:Request){
 const u=new URL(req.url);
 const a=await ttActor(req,u.searchParams.get("organizationId"),{
  mutating:false,need:"member",rate:["leave-future-list",100]});
 if("error" in a)return a.error;
 const requested=u.searchParams.get("employeeId");
 const employeeId=requested&&requested!=="me"?requested:a.employeeId;
 if(!isUuid(employeeId)||(!a.isAdmin&&employeeId!==a.employeeId))
  return json({error:"NOT_FOUND"},404);
 const {data,error}=await a.admin.from("leave_future_reservations")
   .select("id,employee_id,policy_id,requested_start,requested_end,projected_grant_date,requested_units,projected_units,status,converted_request_id,created_at")
   .eq("tenant_id",a.org).eq("employee_id",employeeId)
   .order("created_at",{ascending:false}).limit(100);
 return error?json({error:"LEAVE_FUTURE_READ_FAILED"},503)
   :json({reservations:data??[]});
}

export async function POST(req:Request){
 const body=await readJson(req,20_000);
 if(!body)return json({error:"INVALID_JSON"},400);
 const a=await ttActor(req,body.organizationId,{
  mutating:true,need:"member",rate:["leave-future-submit",20]});
 if("error" in a)return a.error;
 try{return json(await queueFutureLeave(a,body),201);}
 catch(e){return json({error:(e as Error).message.split(":")[0]},409);}
}
