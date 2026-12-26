import "server-only";
import {createCipheriv,createDecipheriv,createHash,randomBytes} from "node:crypto";

const TTL=12*60*60*1000;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Grant={organizationId:string;branchId:string;actorId:string;id:string;expires:number};
function key(){
 const secret=process.env.SUPABASE_SECRET_KEY;
 if(!secret)throw Error("PRESENCE_DISPLAY_SECRET_MISSING");
 return createHash("sha256").update("garciloga-presence-display-v1:"+secret).digest();
}
/** A purpose-specific capability, never an admin session. Only held in the display tab's memory. */
export function sealPresenceDisplay(organizationId:string,branchId:string,actorId:string){
 const grant:Grant={organizationId,branchId,actorId,id:randomBytes(16).toString("hex"),expires:Date.now()+TTL};
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key(),iv);
 const body=Buffer.concat([cipher.update(JSON.stringify(grant),"utf8"),cipher.final()]);
 return {token:Buffer.concat([iv,cipher.getAuthTag(),body]).toString("base64url"),expires:grant.expires};
}
export function openPresenceDisplay(token:unknown):Grant|null{
 try{
  if(typeof token!=="string"||token.length>1024||!/^[A-Za-z0-9_-]+$/.test(token))return null;
  const bytes=Buffer.from(token,"base64url");
  if(bytes.length<29)return null;
  const cipher=createDecipheriv("aes-256-gcm",key(),bytes.subarray(0,12));
  cipher.setAuthTag(bytes.subarray(12,28));
  const p=JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString("utf8")) as Grant;
  if(!UUID.test(p.organizationId)||!UUID.test(p.branchId)||!UUID.test(p.actorId)||typeof p.id!=="string"||!/^[a-f0-9]{32}$/.test(p.id)||!Number.isSafeInteger(p.expires)||p.expires<=Date.now()||p.expires>Date.now()+TTL)return null;
  return p;
 }catch{return null;}
}
