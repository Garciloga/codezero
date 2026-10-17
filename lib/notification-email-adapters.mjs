import {approvedEmailRecipient,notificationEmailSandboxEnabled} from './notification-email-policy.mjs';
import {notificationHttpFailureCode} from './notification-email-failures.mjs';

/** Provider-independent delivery contract; passing fetchImpl permits network-free verification. */
export async function sendNotificationEmail({id,recipient,subject,text},{env=process.env,fetchImpl=fetch}={}){
 if(!notificationEmailSandboxEnabled(env))throw Error('EMAIL_DISABLED');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error('INVALID_JOB');
 if(!approvedEmailRecipient(recipient,env))throw Error('RECIPIENT_DENIED');
 if(typeof subject!=='string'||subject.length<1||subject.length>200||/[\r\n]/.test(subject)
  ||typeof text!=='string'||text.length<1||text.length>4000)throw Error('INVALID_TEMPLATE');
 if(env.CODEZERO_NOTIFICATION_SEND_MODE!=='resend')return {status:'simulated'};
 if(env.CODEZERO_NOTIFICATION_SENDING_APPROVED!=='1'||!env.RESEND_API_KEY||
  !env.CODEZERO_NOTIFICATION_FROM||/[\r\n]/.test(env.CODEZERO_NOTIFICATION_FROM))throw Error('PROVIDER_DISABLED');
 const response=await fetchImpl('https://api.resend.com/emails',{
  method:'POST',headers:{
   'Authorization':'Bearer '+env.RESEND_API_KEY,
   'Content-Type':'application/json',
   'Idempotency-Key':'garciloga-notice-'+id
  },
  body:JSON.stringify({from:env.CODEZERO_NOTIFICATION_FROM,to:[recipient],subject,text}),
  signal:AbortSignal.timeout(10000)
 });
 if(!response.ok){
  // A malformed request or unapproved sender will not recover with retries.
  // Retry only confirmed rate-limit rejection (429). HTTP timeouts and 5xx
  // cannot prove non-delivery, so do not automatically replay the send.
  throw Error(notificationHttpFailureCode(response.status));
 }
 const body=await response.json().catch(()=>null);
 if(!body||typeof body.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$/.test(body.id))throw Error('PROVIDER_UNCERTAIN');
 return {status:'accepted',providerId:body.id};
}
