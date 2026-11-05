import {ttActor,json} from "../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"admin",rate:["leave-employees",100]});
 if("error" in a)return a.error;
 const url=new URL(req.url);
 const {data,error}=await a.admin.from("tt_employees")
  .select("id,display_name,employee_number,hired_on,active")
  .eq("organization_id",a.org).eq("active",true)
  .order("display_name",{ascending:true}).limit(200);
 return error?json({error:"LEAVE_EMPLOYEES_UNAVAILABLE"},503):json({employees:data??[]});
}
