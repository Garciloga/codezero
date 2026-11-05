import {createHmac,timingSafeEqual} from "node:crypto";
import {NextResponse} from "next/server";
import {createAdminSupabase} from "../../../../lib/admin";
import {configuredTargets} from "../../../../lib/nara/publication-authoring";
import {preflightBufferDuplicate,scheduleBufferOnce} from "../../../../lib/nara/buffer-publisher";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{
  status,headers:{"Cache-Control":"private, no-store"}
});
function cronAuthorized(request:Request):boolean{
  const secret=process.env.CRON_SECRET;
  if(!secret||secret.length<32)return false;
  const header=request.headers.get("authorization")||"";
  if(!header.startsWith("Bearer "))return false;
  const token=header.slice(7);
  if(token.length!==secret.length)return false;
  return timingSafeEqual(
    createHmac("sha256",secret).update("nara-buffer-publication").digest(),
    createHmac("sha256",token).update("nara-buffer-publication").digest()
  );
}
/**
 * OFF by default. A one-time executor handover and fresh cross-provider
 * reconciliation must be verified in SQL before any job can be claimed.
 * One request per execution, one committed outbox attempt per job, no retries.
 */
export async function GET(request:Request){
  if(process.env.GARCILOGA_NARA_QUEUE_ENABLED!=="1"||
     process.env.GARCILOGA_NARA_BUFFER_PUBLISH_ENABLED!=="1")
    return reply({error:"NOT_FOUND"},404);
  if(!cronAuthorized(request))return reply({error:"FORBIDDEN"},403);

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
  const {data,error}=await db.rpc("nara_buffer_claim_next",{
    p_now:new Date().toISOString()
  });
  if(error)return reply({error:"OUTBOX_UNAVAILABLE"},503);
  const rows=Array.isArray(data)?data:[];
  const claimed=rows[0] as {
    job_id:string;claim_token:string;channel_id:string;
    account_identity:string;content_text:string;due_at:string
  }|undefined;
  if(!claimed)return reply({
    attempted:false,activePublisher:"chatgpt_or_no_eligible_jobs",published:false
  });
  const safeAccount=claimed.channel_id===channelId &&
    claimed.account_identity===target.accountIdentity &&
    typeof claimed.content_text==="string" &&
    typeof claimed.due_at==="string";

  let outcome:"accepted_scheduled"|"uncertain"="uncertain";
  let postId:string|null=null;
  let reason="provider_attempt_not_sent";
  if(safeAccount){
    try{
      const input={
        organizationId,channelId,apiKey,
        text:claimed.content_text,dueAt:claimed.due_at
      };
      const inventory=await preflightBufferDuplicate(input);
      if(!inventory.complete)reason="remote_inventory_partial";
      else if(inventory.possibleDuplicate)reason="possible_duplicate_in_buffer";
      else {
        // Check delegation again immediately before the outbound mutation.
        // If the owner has paused Nara, do not send. The durable outbox
        // remains single-use and is frozen for reconciliation.
        const gate=await db.rpc("nara_buffer_verify_attempt",{
          p_job:claimed.job_id,p_token:claimed.claim_token
        });
        if(gate.error||gate.data!==true){
          reason="owner_pause_or_cutover_changed";
        } else {
          const response=await scheduleBufferOnce(input);
          if(response.outcome==="accepted"){
          outcome="accepted_scheduled";postId=response.id;
          reason=response.status==="sent"?"remote_sent_pending_readback":"scheduled_in_buffer";
          } else reason=response.reason;
        }
      }
    }catch{reason="remote_inventory_or_request_uncertain";}
  }else reason="account_or_draft_mismatch";

  // If Buffer responded but the DB write fails, DO NOT resubmit:
  // the durable single-attempt reservation still blocks future claims.
  const saved=await db.rpc("nara_buffer_record_scheduling",{
    p_job:claimed.job_id,p_token:claimed.claim_token,
    p_outcome:outcome,p_remote_post_id:postId,
    p_at:new Date().toISOString()
  });
  if(saved.error)return reply({error:"OUTCOME_RECONCILIATION_REQUIRED"},503);
  return reply({
    attempted:outcome==="accepted_scheduled",
    result:saved.data,reason,
    bufferPostId:postId,published:false,
    crossProviderCoverageComplete:false,
    automaticRetries:false
  });
}
