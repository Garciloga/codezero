import {ttActor,json} from "../../../../../lib/time-tracking/server";
import {loadOvertimeMetrics} from "../../../../../lib/time-tracking/overtime-metrics";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"manager",rate:["overtime-alerts",120]});
 if("error" in a)return a.error;
 const {data:settings,error}=await a.admin.from("tt_organization_settings")
  .select("default_timezone").eq("organization_id",a.org).maybeSingle();
 if(error)return json({error:"OVERTIME_SETTINGS_UNAVAILABLE"},503);
 try{return json(await loadOvertimeMetrics(a.admin,a.org,settings?.default_timezone??"America/Mexico_City"));}
 catch{return json({error:"OVERTIME_METRICS_UNAVAILABLE"},503);}
}
