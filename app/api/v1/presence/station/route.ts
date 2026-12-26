import {ttActor,readJson,isUuid,json} from "../../../../../lib/time-tracking/server";
import {sealPresenceDisplay} from "../../../../../lib/time-tracking/presence-display-token";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function POST(req:Request){
 const b=await readJson(req,2048);
 if(!b||!isUuid(b.branchId))return json({error:"PRESENCE_BRANCH_INVALID"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"admin",rate:["presence-qr",80]});
 if("error" in a)return a.error;
 const {data:cfg,error}=await a.admin.from("tt_presence_settings")
  .select("enabled").eq("organization_id",a.org).eq("branch_id",b.branchId).maybeSingle();
 if(error)return json({error:"PRESENCE_CONFIG_UNAVAILABLE"},503);
 if(!cfg?.enabled)return json({error:"PRESENCE_NOT_ENABLED"},409);
 if(b.mode==="display"){
  const {data:branch,error:branchError}=await a.admin.from("tt_branches").select("id").eq("organization_id",a.org).eq("id",b.branchId).eq("active",true).maybeSingle();
  if(branchError||!branch)return json({error:"PRESENCE_BRANCH_INVALID"},409);
  const grant=sealPresenceDisplay(a.org,b.branchId,a.userId);
  return json({path:"/presence-screen#"+grant.token,expiresAt:new Date(grant.expires).toISOString()});
 }
 const {data:challenge,error:writeError}=await a.admin.from("tt_presence_shield_challenges")
  .insert({organization_id:a.org,branch_id:b.branchId,issued_by:a.userId})
  .select("token,expires_at").single();
 if(writeError||!challenge)return json({error:"PRESENCE_CHALLENGE_UNAVAILABLE"},503);
 return json({token:challenge.token,expiresAt:challenge.expires_at,
  url:"https://garciloga.com/p/"+challenge.token},200);
}
