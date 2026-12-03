import 'server-only';
import {createAdminSupabase} from '../admin';
import {
 HARKAT_ATTACHMENT_BUCKET,HARKAT_FILE_MAX_BYTES,HARKAT_FILES_MAX_COUNT,
 HARKAT_FILES_MAX_TOTAL,matchingFileSignature
} from './communications-email.mjs';
import {sendApprovedHarkatMessage} from './communications-resend-adapter.mjs';
import {legacyEnterprisePromotion} from './commercial-transition-guard.mjs';
import {lookupHarkatOutboundMessageId} from './communications-pipeline.mjs';
import {harkatUnsubscribeUrl} from './communications-unsubscribe.mjs';

type Job={job_id:string;lease_token:string;recipient_id:string;campaign_id:string};
type FileRow={
 storage_path:string;filename:string;mime_type:string;file_size:number;
 is_inline:boolean;content_id:string|null
};
export type HarkatDispatchResult={
 claimed:number;accepted:number;suppressed:number;rateLimited:number;
 uncertain:number;stale:number;completed:number;threadLookupPending?:number;reason?:string
};
const maxLimit=(s:string|undefined)=>s&&/^\d{1,3}$/.test(s)?Math.min(100,Math.max(1,Number(s))):100;

/** No external mail is sent unless ALL separate deployment switches are set.
 * This function is only reachable from the authenticated server worker.
 */
export async function processHarkatEmailBatch(scope?:{campaignId:string;actorId:string}):Promise<HarkatDispatchResult>{
 if(process.env.HARKAT_BULK_SEND_ENABLED!=='1'
  ||process.env.HARKAT_EMAIL_SEND_MODE!=='resend'
  ||process.env.HARKAT_EMAIL_SENDING_APPROVED!=='1'
  ||!(process.env.HARKAT_RESEND_API_KEY||process.env.RESEND_API_KEY)
  ||(process.env.VERCEL_ENV==='production'&&!process.env.HARKAT_RESEND_API_KEY)
  ||!process.env.HARKAT_UNSUBSCRIBE_SECRET
  ||!process.env.NEXT_PUBLIC_APP_URL)
  throw Error('HARKAT_BULK_SENDING_DISABLED');
 const admin=createAdminSupabase();
 const cap=maxLimit(process.env.HARKAT_BULK_DAILY_LIMIT);
 const {data:claimed,error}=scope
  ?await admin.rpc('harkat_claim_commercial_template_job',{
   p_campaign:scope.campaignId,p_actor:scope.actorId,p_daily_cap:cap
  })
  :await admin.rpc('harkat_claim_communication_batch',{
   p_limit:Math.min(10,cap),p_daily_cap:cap
  });
 if(error||!Array.isArray(claimed))throw Error('HARKAT_CLAIM_UNAVAILABLE');
 const result:HarkatDispatchResult={claimed:claimed.length,accepted:0,suppressed:0,rateLimited:0,uncertain:0,stale:0,completed:0};
 for(const job of claimed as Job[]){
  let providerStarted=false;
  let disposition:'accepted'|'suppressed'|'uncertain'|'retry'='uncertain';
  let providerId:string|null=null;
  let errorCode:string|null=null;
  try{
   const [r,c,files]=await Promise.all([
    admin.from('harkat_communication_recipients').select('id,email,contact_name,campaign_id')
     .eq('id',job.recipient_id).eq('campaign_id',job.campaign_id).maybeSingle(),
    admin.from('harkat_communication_campaigns').select('id,category,subject,body,status')
     .eq('id',job.campaign_id).maybeSingle(),
    admin.from('harkat_communication_attachments')
     .select('storage_path,filename,mime_type,file_size,is_inline,content_id')
     .eq('campaign_id',job.campaign_id).limit(HARKAT_FILES_MAX_COUNT+1),
   ]);
   if(r.error||c.error||files.error||!r.data||!c.data||!files.data)
    throw Error('LOOKUP_UNAVAILABLE');
   if(c.data.status!=='queued'){disposition='suppressed';errorCode='CAMPAIGN_NOT_QUEUED';}
   else{
    // Retired commercial material is a pre-dispatch review failure, not a network attempt.
    if(legacyEnterprisePromotion({category:c.data.category,subject:c.data.subject,body:c.data.body,attachments:files.data}).length)
     throw Error('HARKAT_LEGACY_COMMERCIAL_REVIEW_REQUIRED');
    if(files.data.length>HARKAT_FILES_MAX_COUNT||
      files.data.reduce((n:number,f:FileRow)=>n+f.file_size,0)>HARKAT_FILES_MAX_TOTAL)
     throw Error('ATTACHMENT_QUOTA_EXCEEDED');
    const prepared=[];
    for(const f of files.data as FileRow[]){
     if(f.file_size>HARKAT_FILE_MAX_BYTES)throw Error('ATTACHMENT_TOO_LARGE');
     const downloaded=await admin.storage.from(HARKAT_ATTACHMENT_BUCKET).download(f.storage_path);
     if(downloaded.error||!downloaded.data)throw Error('ATTACHMENT_UNAVAILABLE');
     const bytes=new Uint8Array(await downloaded.data.arrayBuffer());
     if(bytes.length!==f.file_size||!matchingFileSignature(f.mime_type,bytes))
      throw Error('ATTACHMENT_INVALID');
     prepared.push({
      filename:f.filename,mime_type:f.mime_type,is_inline:f.is_inline,
      content_id:f.content_id,base64:Buffer.from(bytes).toString('base64')
     });
    }
    const recipientEligibility=await admin.rpc('harkat_delivery_eligible',{p_job:job.job_id});
    if(recipientEligibility.error)throw Error('ELIGIBILITY_UNAVAILABLE');
    if(recipientEligibility.data!==true){
     disposition='suppressed';errorCode='ELIGIBILITY_REVOKED';
    }else{
     const unsubscribeUrl=['marketing','product_update'].includes(c.data.category)?
      harkatUnsubscribeUrl(job.recipient_id,process.env.NEXT_PUBLIC_APP_URL!):null;
     // Critical distinction: mark the network boundary BEFORE calling provider.
     // Any timeout, 5xx or unknown provider response is never replayed automatically.
     providerStarted=true;
     const delivery=await sendApprovedHarkatMessage({
      authorization:'verified',jobId:job.job_id,to:r.data.email,subject:c.data.subject,
      body:c.data.body,category:c.data.category,attachments:prepared,unsubscribeUrl
     });
     disposition='accepted';providerId=delivery.providerId;
    }
   }
  }catch(e){
   errorCode=e instanceof Error?e.message.slice(0,96):'UNKNOWN';
   disposition=errorCode==='PROVIDER_RATE_LIMIT'?'retry':'uncertain';
   // A failed local lookup or invalid attachment did not contact provider,
   // but still stays terminal until an operator diagnoses it.
   if(!providerStarted&&disposition==='uncertain')errorCode='PRE_DISPATCH_'+errorCode.slice(0,80);
  }
  const {data:finished,error:finishError}=await admin.rpc('harkat_finish_communication_job',{
   p_job:job.job_id,p_lease:job.lease_token,p_state:disposition,
   p_provider_message_id:providerId,p_error_code:errorCode
  });
  if(finishError||finished!==true){result.stale++;continue;}
  if(disposition==='accepted')result.accepted++;
  else if(disposition==='suppressed')result.suppressed++;
  else if(disposition==='retry')result.rateLimited++;
  else result.uncertain++;
 }
 // Metadata reconciliation is separate from sending. Never re-send an accepted
 // message because a provider lookup or thread registration failed.
 if(process.env.HARKAT_PIPELINE_SYNC_ENABLED==='1'){
  const pending=await admin.from('harkat_communication_delivery_jobs')
   .select('id,recipient_id,campaign_id,provider_message_id,harkat_communication_campaigns!inner(audience,category)')
   .eq('harkat_communication_campaigns.audience','prospects')
   .eq('harkat_communication_campaigns.category','marketing')
   .or('state.eq.accepted,delivery_state.in.(sent,delivered)')
   .is('outbound_message_id',null).not('provider_message_id','is',null)
   .order('created_at',{ascending:true}).limit(3);
  if(pending.error)result.threadLookupPending=1;
  for(const row of pending.data??[]){
   const recipient=await admin.from('harkat_communication_recipients').select('email')
    .eq('id',row.recipient_id).eq('campaign_id',row.campaign_id).maybeSingle();
   const messageId=recipient.data?await lookupHarkatOutboundMessageId({
    providerId:row.provider_message_id!,email:recipient.data.email,
    key:process.env.HARKAT_RESEND_READ_API_KEY||process.env.HARKAT_RESEND_API_KEY||process.env.RESEND_API_KEY
   }):null;
   if(!messageId){result.threadLookupPending=(result.threadLookupPending??0)+1;continue;}
   const saved=await admin.rpc('harkat_register_outbound_thread',{
    p_job:row.id,p_provider:row.provider_message_id,p_message:messageId});
   if(saved.error||saved.data!==true)result.threadLookupPending=(result.threadLookupPending??0)+1;
  }
 }
 // Complete only campaigns whose EVERY recipient is terminal. Calling
 // this even for an empty batch repairs a previous worker interruption.
 // Uncertain results always prevent automatic completion.
 const closed=await admin.rpc('harkat_finalize_ready_communications',{p_limit:100});
 if(closed.error||typeof closed.data!=='number')
  throw Error('HARKAT_CAMPAIGN_COMPLETION_UNAVAILABLE');
 result.completed=closed.data;
 return result;
}
