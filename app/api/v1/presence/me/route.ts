import {ttActor,json} from "../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"member",rate:["presence-me",120]});
 if("error" in a)return a.error;
 if(!a.employeeId)return json({enabled:false});
 const {data:employee,error}=await a.admin.from("tt_employees").select("branch_id")
  .eq("organization_id",a.org).eq("id",a.employeeId).maybeSingle();
 if(error)return json({error:"PRESENCE_CHECK_UNAVAILABLE"},503);
 if(!employee?.branch_id)return json({enabled:false});
 const {data:settings,error:configError}=await a.admin.from("tt_presence_settings")
  .select("enabled,radius_meters,offline_policy")
  .eq("organization_id",a.org).eq("branch_id",employee.branch_id).maybeSingle();
 return configError?json({error:"PRESENCE_CHECK_UNAVAILABLE"},503):
  json({enabled:settings?.enabled===true,radiusMeters:settings?.radius_meters??50,offlinePolicy:"PROVISIONAL_REVIEW"});
}
