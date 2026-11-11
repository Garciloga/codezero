import {createHash,randomBytes} from "node:crypto";
import {ttActor,isUuid,readJson,json} from "../../../../../lib/time-tracking/server";
export const dynamic="force-dynamic";export const runtime="nodejs";
export async function POST(req:Request){
 const b=await readJson(req,2048);
 if(!b||!isUuid(b.branchId))return json({error:"PRESENCE_BRANCH_REQUIRED"},400);
 const a=await ttActor(req,b.organizationId,{mutating:true,need:"admin",rate:["presence-display",180]});
 if("error" in a)return a.error;
 const {data:settings,error:cfgError}=await a.admin.from("tt_presence_settings")
  .select("enabled").eq("organization_id",a.org).eq("branch_id",b.branchId).maybeSingle();
 if(cfgError)return json({error:"PRESENCE_SETTINGS_UNAVAILABLE"},503);
 if(!settings?.enabled)return json({error:"PRESENCE_OFFICE_DISABLED"},409);
 const {data:branch,error:branchError}=await a.admin.from("tt_branches").select("id")
   .eq("organization_id",a.org).eq("id",b.branchId).eq("active",true).maybeSingle();
 if(branchError||!branch)return json({error:"PRESENCE_BRANCH_NOT_FOUND"},409);
 // 96 random bits, SHA-256 at rest. The plaintext never goes to a broad staff API.
 const token="p1_"+randomBytes(12).toString("base64url");
 const now=Date.now(),expiresAt=new Date(now+30_000).toISOString();
 const hash=createHash("sha256").update(token).digest("hex");
 const {error}=await a.admin.from("tt_presence_challenges").insert({
  organization_id:a.org,branch_id:b.branchId,token_hash:hash,issued_by:a.userId,
  issued_at:new Date(now).toISOString(),expires_at:expiresAt,
 });
 if(error)return json({error:"PRESENCE_QR_GENERATION_FAILED"},503);
 // Opportunistic capped cleanup of obsolete display secrets; never deletes proofs.
 void a.admin.from("tt_presence_challenges").delete()
  .eq("organization_id",a.org).eq("branch_id",b.branchId)
  .lt("expires_at",new Date(now-24*60*60*1000).toISOString()).then(()=>{});
 return json({token,qrUrl:"https://garciloga.com/p/"+token,expiresAt});
}
