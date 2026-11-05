import {createHmac,timingSafeEqual} from "node:crypto";
import {NextResponse} from "next/server";
import {createAdminSupabase} from "../../../../lib/admin";
import {configuredTargets} from "../../../../lib/nara/publication-authoring";
import {getBufferDelivery} from "../../../../lib/nara/buffer-publisher";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{
  status,headers:{"Cache-Control":"private, no-store"}
});
function authorized(request:Request):boolean{
  const secret=process.env.CRON_SECRET;
  if(!secret||secret.length<32)return false;
  const authorization=request.headers.get("authorization")||"";
  if(!authorization.startsWith("Bearer "))return false;
  const token=authorization.slice(7);
  if(token.length!==secret.length)return false;
  return timingSafeEqual(
    createHmac("sha256",secret).update("nara-buffer-confirm").digest(),
    createHmac("sha256",token).update("nara-buffer-confirm").digest()
  );
}
/** Read only official Buffer status, write only confirmed state into SQL. */
export async function GET(request:Request){
  if(process.env.GARCILOGA_NARA_QUEUE_ENABLED!=="1"||
     process.env.GARCILOGA_NARA_BUFFER_CONFIRM_ENABLED!=="1")
    return reply({error:"NOT_FOUND"},404);
  if(!authorized(request))return reply({error:"FORBIDDEN"},403);
  const organizationId=process.env.GARCILOGA_NARA_BUFFER_ORGANIZATION_ID||"";
  const channelId=process.env.GARCILOGA_NARA_BUFFER_CHANNEL_ID||"";
  const apiKey=process.env.GARCILOGA_NARA_BUFFER_API_KEY||"";
  const target=configuredTargets(process.env.GARCILOGA_NARA_ALLOWED_TARGETS)
    .find(t=>t.provider==="buffer"&&t.channel==="linkedin"&&
      t.accountId===channelId&&t.accountIdentity.startsWith("linkedin:"));
  if(!target||!/^[a-f0-9]{24}$/.test(organizationId)||
     !/^[a-f0-9]{24}$/.test(channelId)||!apiKey)
    return reply({error:"BUFFER_NOT_CONFIGURED"},503);
  const db=createAdminSupabase();
  const {data,error}=await db.rpc("nara_buffer_list_delivery_checks",{p_limit:10});
  if(error)return reply({error:"CONFIRM_QUEUE_UNAVAILABLE"},503);
  let verified=0,stillScheduled=0,uncertain=0;
  for(const job of Array.isArray(data)?data:[]){
    if(job.channel_id!==channelId||typeof job.content_text!=="string"||
       typeof job.remote_post_id!=="string") {
      uncertain++;continue;
    }
    try{
      const post=await getBufferDelivery(
        {organizationId,channelId,apiKey},job.remote_post_id
      );
      const sameContent=post.text===job.content_text;
      const sameDue=post.dueAt!==null &&
        Date.parse(post.dueAt)===Date.parse(job.due_at);
      if(!sameContent||!sameDue||post.status==="unknown"){
        uncertain++;continue;
      }
      if(post.status==="sent"&&!post.sentAt){
        uncertain++;continue;
      }
      const result=await db.rpc("nara_buffer_confirm_delivery",{
        p_job:job.job_id,p_post_id:post.id,p_status:post.status,
        p_sent_at:post.sentAt,p_external_link:post.externalLink,
        p_checked_at:new Date().toISOString()
      });
      if(result.error){uncertain++;continue;}
      if(result.data==="published")verified++;
      else if(result.data==="external_scheduled")stillScheduled++;
      else uncertain++;
    }catch{uncertain++;}
  }
  return reply({
    readOnlyProviderQuery:true,verifiedSent:verified,stillScheduled,uncertain,
    publishedClaimsOnlyWithReceipt:true,automaticRetries:false
  },uncertain>0?207:200);
}
