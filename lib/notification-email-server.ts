import 'server-only';
import {createAdminSupabase} from './admin';
import {sendNotificationEmail} from './notification-email-adapters.mjs';
import {notificationFailureDisposition} from './notification-email-failures.mjs';
import {notificationQuotaDisposition} from './notification-email-quota-policy.mjs';
import {notificationProviderBeginDisposition} from './notification-email-call-policy.mjs';
import {
 validNotificationOrganization,scheduledNotificationAt,canDeliverNotificationOrganization,
 validNotificationLocale,renderNotificationOverride
} from './notification-delivery-policy.mjs';
import {
 approvedEmailRecipient,isEmailNoticeType,notificationEmailSandboxEnabled,
 notificationEmailTemplate,validNotificationKey,validNotificationUser
} from './notification-email-policy.mjs';

type EnqueueResult='disabled'|'invalid'|'not_opted_in'|'not_authorized'|'suppressed'|'queued'|'duplicate'|'unavailable';
type ClaimedEmail={id:string;user_id:string;organization_id:string|null;event_key:string;category:string;attempts:number};
const TABLE='notification_email_outbox';
const noCache={'Cache-Control':'private, no-store'};

/** Call only AFTER a verified server-side business mutation; never from arbitrary client inputs.
 * Consent is checked at enqueue and once more immediately before dispatch.
 */
export async function queueNotificationEmail(
 userId:string,category:string,eventKey:string,
 options:{organizationId?:string|null;deliverAt?:string|null}={}
):Promise<EnqueueResult>{
 if(!notificationEmailSandboxEnabled())return 'disabled';
 if(!validNotificationUser(userId)||!isEmailNoticeType(category)||!validNotificationKey(eventKey))return 'invalid';
 const organizationId=options.organizationId??null;
 if(organizationId!==null&&!validNotificationOrganization(organizationId))return 'invalid';
 let deliverAt:string|null;
 try{deliverAt=scheduledNotificationAt(options.deliverAt);}catch{return 'invalid';}
 try{
  const admin=createAdminSupabase();
  if(organizationId){
   const [m,o]=await Promise.all([
    admin.from('organization_memberships').select('active,role')
     .eq('organization_id',organizationId).eq('user_id',userId).maybeSingle(),
    admin.from('organizations').select('active').eq('id',organizationId).maybeSingle()
   ]);
   if(m.error||o.error)return 'unavailable';
   if(!canDeliverNotificationOrganization(m.data,o.data))return 'not_authorized';
  }
  const [pref,blocked]=await Promise.all([
   admin.from('notification_email_preferences').select('opted_in,enabled_types')
    .eq('user_id',userId).maybeSingle(),
   admin.from('notification_email_suppressions').select('user_id').eq('user_id',userId).maybeSingle()
  ]);
  if(pref.error||blocked.error)return 'unavailable';
  if(blocked.data)return 'suppressed';
  const p=pref.data;
  if(!p?.opted_in||!Array.isArray(p.enabled_types)||!p.enabled_types.includes(category))return 'not_opted_in';
  const {error}=await admin.from(TABLE).insert({
   user_id:userId,category,event_key:eventKey,organization_id:organizationId,
   ...(deliverAt?{scheduled_for:deliverAt,next_attempt_at:deliverAt}:{})
  });
  return error?.code==='23505'?'duplicate':error?'unavailable':'queued';
 }catch{return 'unavailable';}
}
function safeOrigin(value:string|undefined){
 try{
  const u=new URL(value||'');
  if(!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||u.pathname!=='/')return null;
  return u.origin;
 }catch{return null;}
}
async function updateClaim(admin:ReturnType<typeof createAdminSupabase>,job:ClaimedEmail,status:string,extra:Record<string,unknown>={}){
 // Database RPC atomically changes only the claimed attempt and writes the audit event.
 const {data,error}=await admin.rpc('finish_notification_email_attempt',{
  p_id:job.id,p_attempt:job.attempts,p_status:status,
  p_error_code:extra.last_error_code??null,p_provider_id:extra.provider_id??null,
  p_next_attempt_at:extra.next_attempt_at??null
 });
 return !error&&data===true;
}
const retryAfter=(attempts:number)=>new Date(Date.now()+Math.min(6*3600,Math.pow(2,attempts)*60)*1000).toISOString();
async function markFailed(admin:ReturnType<typeof createAdminSupabase>,job:ClaimedEmail,code:string){
 const status=notificationFailureDisposition(code,job.attempts);
 return updateClaim(admin,job,status,{
  ...(status==='pending'?{next_attempt_at:retryAfter(job.attempts)}:{}),
  last_error_code:code
 });
}
export type EmailDispatchSummary={claimed:number;accepted:number;simulated:number;suppressed:number;retried:number;stale:number;uncertain:number;failed:number};
/** Authenticated backend batch. 2xx from provider means *accepted*, not delivered.
 * The code deliberately defaults to dry_run; provider use requires explicit later activation.
 */
export async function dispatchNotificationEmailBatch():Promise<EmailDispatchSummary>{
 if(!notificationEmailSandboxEnabled())throw Error('EMAIL_DISABLED');
 const admin=createAdminSupabase();
 const {data:batch,error}=await admin.rpc('claim_notification_email_batch',{p_limit:10});
 if(error||!Array.isArray(batch))throw Error('EMAIL_QUEUE_UNAVAILABLE');
 const result:EmailDispatchSummary={claimed:batch.length,accepted:0,simulated:0,suppressed:0,retried:0,stale:0,uncertain:0,failed:0};
 const origin=safeOrigin(process.env.NEXT_PUBLIC_APP_URL);
 for(const job of batch as ClaimedEmail[]){
  let providerCallStarted=false;
  let providerAccepted=false;
  try{
   const [pref,profile,userResult,blocked]=await Promise.all([
    admin.from('notification_email_preferences').select('opted_in,enabled_types,locale').eq('user_id',job.user_id).maybeSingle(),
    admin.from('profiles').select('status').eq('id',job.user_id).maybeSingle(),
    admin.auth.admin.getUserById(job.user_id),
    admin.from('notification_email_suppressions').select('user_id').eq('user_id',job.user_id).maybeSingle()
   ]);
   const recipient=userResult.data?.user?.email;
   if(job.organization_id){
    const [membership,organization]=await Promise.all([
     admin.from('organization_memberships').select('active,role')
      .eq('organization_id',job.organization_id).eq('user_id',job.user_id).maybeSingle(),
     admin.from('organizations').select('active').eq('id',job.organization_id).maybeSingle()
    ]);
    if(membership.error||organization.error)throw Error('LOOKUP_UNAVAILABLE');
    if(!canDeliverNotificationOrganization(membership.data,organization.data)){
     if(!await updateClaim(admin,job,'suppressed',{last_error_code:'MEMBERSHIP_REVOKED'}))throw Error('UPDATE_FAILED');
     result.suppressed++;continue;
    }
   }
   if(pref.error||profile.error||userResult.error||blocked.error)throw Error('LOOKUP_UNAVAILABLE');
   if(blocked.data){
    if(!await updateClaim(admin,job,'suppressed',{last_error_code:'DELIVERY_BLOCKED'}))throw Error('UPDATE_FAILED');
    result.suppressed++;continue;
   }
   const eligible=Boolean(pref.data?.opted_in&&pref.data.enabled_types?.includes(job.category)
    &&profile.data?.status==='active'&&userResult.data?.user?.email_confirmed_at
    &&recipient&&approvedEmailRecipient(recipient)&&origin&&isEmailNoticeType(job.category));
   if(!eligible){
    if(!await updateClaim(admin,job,'suppressed',{last_error_code:'NOT_ELIGIBLE'}))throw Error('UPDATE_FAILED');
    result.suppressed++;continue;
   }
   const locale=validNotificationLocale(pref.data?.locale)?pref.data!.locale:'es';
   let rendered=notificationEmailTemplate(job.category,locale,origin!);
   if(job.organization_id){
    const {data:override,error:overrideError}=await admin.from('notification_email_templates')
     .select('subject,body').eq('organization_id',job.organization_id)
     .eq('category',job.category).eq('locale',locale).maybeSingle();
    if(overrideError)throw Error('LOOKUP_UNAVAILABLE');
    if(override)rendered=renderNotificationOverride(override,origin!);
   }
   // Atomic reservation per (user, UTC day, job, attempt): concurrent workers cannot bypass 10.
   // Reserve only after validation and rendering, immediately before delivery.
   const {data:reserved,error:quotaError}=await admin.rpc('reserve_notification_email_quota',{
    p_id:job.id,p_attempt:job.attempts
   });
   if(quotaError)throw Error('QUOTA_UNAVAILABLE');
   const quota=notificationQuotaDisposition(reserved);
   if(quota.action==='retry')throw Error('QUOTA_UNAVAILABLE');
   if(quota.action==='skip'){
    // Leave a lost lease untouched: another worker may already own the next attempt.
    result.stale++;continue;
   }
   if(quota.action==='suppress'){
    if(!await updateClaim(admin,job,'suppressed',{last_error_code:quota.errorCode}))throw Error('UPDATE_FAILED');
    result.suppressed++;continue;
   }
   if(process.env.CODEZERO_NOTIFICATION_SEND_MODE==='resend'){
    // Record the irreversible external side effect BEFORE calling the provider.
    // An ambiguous RPC result must never authorize the HTTP request.
    const {data:begun,error:beginError}=await admin.rpc('begin_notification_email_provider_call',{
     p_id:job.id,p_attempt:job.attempts
    });
    if(beginError){result.uncertain++;continue;}
    const action=notificationProviderBeginDisposition(begun);
    if(action==='skip'){result.stale++;continue;}
    if(action==='suppress'){
     if(!await updateClaim(admin,job,'suppressed',{last_error_code:'ELIGIBILITY_CHANGED'}))throw Error('UPDATE_FAILED');
     result.suppressed++;continue;
    }
    if(action!=='send'){result.uncertain++;continue;}
    providerCallStarted=true;
   }
   const sent=await sendNotificationEmail({id:job.id,recipient:recipient!,subject:rendered.subject,text:rendered.text});
   if(sent.status==='simulated'){
    if(!await updateClaim(admin,job,'simulated',{last_error_code:null}))throw Error('UPDATE_FAILED');
    result.simulated++;continue;
   }
   providerAccepted=true;
   if(!await updateClaim(admin,job,'accepted',{provider_id:sent.providerId,accepted_at:new Date().toISOString(),last_error_code:null}))throw Error('UPDATE_FAILED');
   result.accepted++;
  }catch(err){
   if(providerAccepted){
    // The provider accepted the message. If local persistence failed, never
    // turn that acknowledgement into a queued retry. Lease expiry quarantines it.
    result.uncertain++;continue;
   }
   const code=providerCallStarted&&!(err instanceof Error&&['PROVIDER_DISABLED','PROVIDER_PERMANENT','PROVIDER_TEMPORARY','RECIPIENT_DENIED','INVALID_JOB','INVALID_TEMPLATE','EMAIL_DISABLED'].includes(err.message))
    ?'PROVIDER_UNCERTAIN'
    :err instanceof Error&&['LOOKUP_UNAVAILABLE','QUOTA_UNAVAILABLE','PROVIDER_DISABLED','PROVIDER_TEMPORARY','PROVIDER_PERMANENT','PROVIDER_UNCERTAIN','UPDATE_FAILED','RECIPIENT_DENIED','EMAIL_DISABLED','INVALID_JOB','INVALID_TEMPLATE','INVALID_ORIGIN'].includes(err.message)?err.message:'PROCESSING_ERROR';
   try{
    const status=notificationFailureDisposition(code,job.attempts);
    if(await markFailed(admin,job,code)){
     if(status==='pending')result.retried++;
     else result.failed++;
    }else result.failed++;
   }catch{result.failed++;}
  }
 }
 return result;
}
export {noCache};
