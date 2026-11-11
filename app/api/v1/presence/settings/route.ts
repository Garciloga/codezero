import {ttActor,isUuid,readJson,json} from "../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function GET(req:Request){
 const a=await ttActor(req,new URL(req.url).searchParams.get("organizationId"),{
  mutating:false,need:"admin",rate:["presence-settings",60]});
 if("error" in a)return a.error;
 const {data,error}=await a.admin.from("tt_presence_settings")
  .select("branch_id,enabled,mode,radius_meters,gps_accuracy_limit_meters,alerts_enabled,offline_policy")
  .eq("organization_id",a.org);
 return error?json({error:"PRESENCE_SETTINGS_UNAVAILABLE"},503):json({settings:data??[]});
}
export async function POST(req:Request){
 const b=await readJson(req,4096);
 if(!b||!isUuid(b.branchId)||typeof b.enabled!=="boolean"
  ||typeof b.radiusMeters!=="number"||!Number.isInteger(b.radiusMeters)||b.radiusMeters<10||b.radiusMeters>300
  ||typeof b.alertsEnabled!=="boolean")
  return json({error:"PRESENCE_SETTINGS_INVALID"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"admin",rate:["presence-settings-save",20]});
 if("error" in a)return a.error;
 const {data:branch,error:branchError}=await a.admin.from("tt_branches").select("id")
  .eq("organization_id",a.org).eq("id",b.branchId).eq("active",true).maybeSingle();
 if(branchError||!branch)return json({error:"PRESENCE_BRANCH_NOT_FOUND"},400);
 if(b.enabled){
  const {data:geofences,error:geoError}=await a.admin.from("tt_geofences").select("id")
   .eq("organization_id",a.org).eq("branch_id",b.branchId).eq("kind","CIRCLE").eq("active",true).limit(1);
  if(geoError||!geofences?.length)return json({error:"PRESENCE_GEOFENCE_REQUIRED"},409);
 }
 const {error}=await a.admin.from("tt_presence_settings").upsert({
  organization_id:a.org,branch_id:b.branchId,enabled:b.enabled,mode:"GPS_QR",
  radius_meters:b.radiusMeters,gps_accuracy_limit_meters:35,
  alerts_enabled:b.alertsEnabled,offline_policy:"PROVISIONAL_REVIEW",
  updated_at:new Date().toISOString(),updated_by:a.userId,
 },{onConflict:"organization_id,branch_id"});
 return error?json({error:"PRESENCE_SETTINGS_SAVE_FAILED"},503):json({ok:true});
}
