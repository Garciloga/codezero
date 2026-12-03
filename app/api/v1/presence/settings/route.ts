import {ttActor,readJson,isUuid,json} from "../../../../../lib/time-tracking/server";
import {effectivePresencePolicy} from "../../../../../lib/time-tracking/multisite-presence";
export const dynamic="force-dynamic";
export const runtime="nodejs";

export async function GET(req:Request){
 const u=new URL(req.url);
 const a=await ttActor(req,u.searchParams.get("organizationId"),{mutating:false,need:"member",rate:["presence-read",180]});
 if("error" in a)return a.error;
 if(!a.employeeId)return json({enabled:false,radiusMeters:50});
 // Multi-site policy wins over the home branch; the response only lists the sites the person may use.
 let policy;
 try{policy=await effectivePresencePolicy(a.admin,a.org,a.employeeId);}catch{return json({error:"PRESENCE_UNAVAILABLE"},503);}
 if(policy){
  if(policy.mode==="NOT_REQUIRED")return json({enabled:false,radiusMeters:50,multisite:true});
  const {data:sites,error:sitesError}=await a.admin.from("tt_branches").select("id,name").eq("organization_id",a.org)
   .in("id",policy.authorizedBranchIds).eq("active",true).order("name");
  if(sitesError)return json({error:"PRESENCE_UNAVAILABLE"},503);
  return json({enabled:true,radiusMeters:50,multisite:true,sites:(sites??[]).map(x=>x.name)});
 }
 const {data:employee,error:employeeError}=await a.admin.from("tt_employees")
  .select("branch_id").eq("organization_id",a.org).eq("id",a.employeeId).eq("active",true).maybeSingle();
 if(employeeError)return json({error:"PRESENCE_UNAVAILABLE"},503);
 if(!employee?.branch_id)return json({enabled:false,radiusMeters:50});
 const {data:cfg,error}=await a.admin.from("tt_presence_settings")
  .select("enabled,radius_meters,alerts_enabled").eq("organization_id",a.org)
  .eq("branch_id",employee.branch_id).maybeSingle();
 if(error)return json({error:"PRESENCE_UNAVAILABLE"},503);
 return json({enabled:cfg?.enabled===true,radiusMeters:cfg?.radius_meters??50,alertsEnabled:cfg?.alerts_enabled??true});
}
export async function POST(req:Request){
 const b=await readJson(req,2048);
 if(!b||!isUuid(b.branchId)||typeof b.enabled!=="boolean"||typeof b.alertsEnabled!=="boolean"
  ||typeof b.radiusMeters!=="number"||!Number.isInteger(b.radiusMeters)
  ||b.radiusMeters<25||b.radiusMeters>300||b.radiusMeters%25!==0)
  return json({error:"PRESENCE_SETTINGS_INVALID"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"admin",rate:["presence-settings",40]});
 if("error" in a)return a.error;
 const {data:branch,error:branchError}=await a.admin.from("tt_branches")
  .select("id").eq("organization_id",a.org).eq("id",b.branchId).eq("active",true).maybeSingle();
 if(branchError||!branch)return json({error:"PRESENCE_BRANCH_UNAVAILABLE"},404);
 if(b.enabled){
  const {data:fence,error:fenceError}=await a.admin.from("tt_geofences")
   .select("id").eq("organization_id",a.org).eq("branch_id",b.branchId)
   .eq("kind","CIRCLE").eq("active",true).limit(1);
  if(fenceError)return json({error:"PRESENCE_GEOFENCE_CHECK_FAILED"},503);
  if(!fence?.length)return json({error:"PRESENCE_OFFICE_LOCATION_MISSING"},409);
 }
 const {error}=await a.admin.from("tt_presence_settings").upsert({
  organization_id:a.org,branch_id:b.branchId,enabled:b.enabled,alerts_enabled:b.alertsEnabled,
  radius_meters:b.radiusMeters,mode:"GPS_QR",offline_policy:"PROVISIONAL_REVIEW",
  updated_at:new Date().toISOString(),updated_by:a.userId
 },{onConflict:"organization_id,branch_id"});
 return error?json({error:"PRESENCE_SETTINGS_SAVE_FAILED"},503):json({ok:true});
}
