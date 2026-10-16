import 'server-only';
import {createAdminSupabase} from './admin';
import {
 approvedEmailRecipient,isEmailNoticeType,notificationEmailSandboxEnabled,
 notificationEmailTemplate,validNotificationKey,validNotificationUser
} from './notification-email-policy.mjs';

type EnqueueResult='disabled'|'invalid'|'not_opted_in'|'queued'|'duplicate'|'unavailable';
type ClaimedEmail={id:string;user_id:string;event_key:string;category:string;attempts:number};
const TABLE='notification_email_outbox';
const noCache={'Cache-Control':'private, no-store'};

/** Call only AFTER a verified server-side business mutation; never from arbitrary client inputs.
 * Consent is checked at enqueue and once more immediately before dispatch.
 */
export async function queueNotificationEmail(userId:string,category:string,eventKey:string):Promise<EnqueueResult>{
 if(!notificationEmailSandboxEnabled())return 'disabled';
 if(!validNotificationUser(userId)||!isEmailNoticeType(category)||!validNotificationKey(eventKey))return 'invalid';
 try{
  const admin=createAdminSupabase();
  const {data:p,error:prefError}=await admin.from('notification_email_preferences')
   .select('opted_in,enabled_types').eq('user_id',userId).maybeSingle();
  if(prefError)return 'unavailable';
  if(!p?.opted_in||!Array.isArray(p.enabled_types)||!p.enabled_types.includes(category))return 'not_opted_in';
  const {error}=await admin.from(TABLE).insert({user_id:userId,category,event_key:eventKey});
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
 const {error,count}=await admin.from(TABLE).update({status,locked_at:null,...extra},{count:'exact'})
  .eq('id',job.id).eq('status','sending').eq('attempts',job.attempts);
 return !error&&count===1;
}
const retryAfter=(attempts:number)=>new Date(Date.now()+Math.min(6*3600,Math.pow(2,attempts)*60)*1000).toISOString();
async function markFailed(admin:ReturnType<typeof createAdminSupabase>,job:ClaimedEmail,code:string){
 return updateClaim(admin,job,job.attempts>=5?'dead':'pending',{
  next_attempt_at:retryAfter(job.attempts),last_error_code:code
 });
}
export type EmailDispatchSummary={claimed:number;accepted:number;simulated:number;suppressed:number;retried:number;failed:number};
/** Authenticated backend batch. 2xx from provider means *accepted*, not delivered.
 * The code deliberately defaults to dry_run; provider use requires explicit later activation.
 */
export async function dispatchNotificationEmailBatch():Promise<EmailDispatchSummary>{
 if(!notificationEmailSandboxEnabled())throw Error('EMAIL_DISABLED');
 const admin=createAdminSupabase();
 const {data:batch,error}=await admin.rpc('claim_notification_email_batch',{p_limit:10});
 if(error||!Array.isArray(batch))throw Error('EMAIL_QUEUE_UNAVAILABLE');
 const result:EmailDispatchSummary={claimed:batch.length,accepted:0,simulated:0,suppressed:0,retried:0,failed:0};
 const origin=safeOrigin(process.env.NEXT_PUBLIC_APP_URL);
 for(const job of batch as ClaimedEmail[]){
  try{
   const [pref,profile,userResult]=await Promise.all([
    admin.from('notification_email_preferences').select('opted_in,enabled_types,locale').eq('user_id',job.user_id).maybeSingle(),
    admin.from('profiles').select('status').eq('id',job.user_id).maybeSingle(),
    admin.auth.admin.getUserById(job.user_id)
   ]);
   const recipient=userResult.data?.user?.email;
   if(pref.error||profile.error||userResult.error)throw Error('LOOKUP_UNAVAILABLE');
   const eligible=Boolean(pref.data?.opted_in&&pref.data.enabled_types?.includes(job.category)
    &&profile.data?.status==='active'&&userResult.data?.user?.email_confirmed_at
    &&recipient&&approvedEmailRecipient(recipient)&&origin&&isEmailNoticeType(job.category));
   if(!eligible){
    if(!await updateClaim(admin,job,'suppressed',{last_error_code:'NOT_ELIGIBLE'}))throw Error('UPDATE_FAILED');
    result.suppressed++;continue;
   }
   const {count,error:countError}=await admin.from(TABLE)
    .select('id',{head:true,count:'exact'}).eq('user_id',job.user_id)
    .in('status',['accepted','simulated']).gte('created_at',new Date(Date.now()-86400000).toISOString());
   if(countError)throw Error('COUNT_UNAVAILABLE');
   if((count??0)>=10){
    if(!await updateClaim(admin,job,'suppressed',{last_error_code:'DAILY_LIMIT'}))throw Error('UPDATE_FAILED');
    result.suppressed++;continue;
   }
   const rendered=notificationEmailTemplate(job.category,pref.data?.locale ?? 'es',origin!);
   if(process.env.CODEZERO_NOTIFICATION_SEND_MODE!=='resend'){
    if(!await updateClaim(admin,job,'simulated',{last_error_code:null}))throw Error('UPDATE_FAILED');
    result.simulated++;continue;
   }
   // No real provider requests until an explicit deployment decision and allowlist.
   if(process.env.CODEZERO_NOTIFICATION_SENDING_APPROVED!=='1'
    ||!process.env.RESEND_API_KEY||!process.env.CODEZERO_NOTIFICATION_FROM
    ||/[\r\n]/.test(process.env.CODEZERO_NOTIFICATION_FROM))throw Error('PROVIDER_DISABLED');
   const response=await fetch('https://api.resend.com/emails',{
    method:'POST',
    headers:{
     'Authorization':'Bearer '+process.env.RESEND_API_KEY,
     'Content-Type':'application/json',
     'Idempotency-Key':'garciloga-notice-'+job.id
    },
    body:JSON.stringify({from:process.env.CODEZERO_NOTIFICATION_FROM,to:[recipient],subject:rendered.subject,text:rendered.text}),
    signal:AbortSignal.timeout(10000)
   });
   if(!response.ok)throw Error('PROVIDER_REJECTED');
   const payload=await response.json().catch(()=>null);
   if(!payload||typeof payload.id!=='string'||payload.id.length>200)throw Error('PROVIDER_UNCERTAIN');
   if(!await updateClaim(admin,job,'accepted',{provider_id:payload.id,accepted_at:new Date().toISOString(),last_error_code:null}))throw Error('UPDATE_FAILED');
   result.accepted++;
  }catch(err){
   const code=err instanceof Error&&['LOOKUP_UNAVAILABLE','COUNT_UNAVAILABLE','PROVIDER_DISABLED','PROVIDER_REJECTED','PROVIDER_UNCERTAIN','UPDATE_FAILED'].includes(err.message)?err.message:'PROCESSING_ERROR';
   try{if(await markFailed(admin,job,code))result.retried++;else result.failed++;}
   catch{result.failed++;}
  }
 }
 return result;
}
export {noCache};
