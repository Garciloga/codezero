import 'server-only';
import {createAdminSupabase} from './admin';
import {consumeRateLimit} from './rate-limit';
import {JOB_PROVIDERS,PROVIDER_LIMITS,retryableStatus,render,type JobKind} from './ops';
import {runFinanceDaily} from './finance-daily';
import {deliverWebhook,runIntegrations,syncCalendars} from './integrations-server';
import {allowedWebhook,webhookBody,type Provider} from './passport-connect';
type Admin=ReturnType<typeof createAdminSupabase>;
type Job={id:string;kind:JobKind;lease:string;attempts:number;max_attempts:number;payload:Record<string,unknown>};
export type JobResult={ok:true;result?:Record<string,unknown>}|{ok:false;error:string;retryable:boolean};
class ProviderBusy extends Error{}
async function spend(provider:string){const limit=PROVIDER_LIMITS[provider];if(!limit)return;const r=await consumeRateLimit('ops-provider:'+provider,limit,60);if(!r.allowed)throw new ProviderBusy(provider);}

/** Sends queued emails one by one with the outbox id as idempotency key, so a retry never duplicates a message. */
export async function dispatchNotifications(admin:Admin,fetcher:typeof fetch=fetch,limit=20){
 const key=process.env.RESEND_API_KEY;if(!key)return {sent:0,failed:0,skipped:'RESEND_NOT_CONFIGURED'};
 const claimed=await admin.rpc('notify_claim',{p_limit:limit});if(claimed.error)throw Error('OUTBOX_UNAVAILABLE');
 let sent=0,failed=0;
 for(const m of (claimed.data??[]) as {id:string;lease:string;sender:string;recipient_email:string;subject:string;body_text:string}[]){
  let ok=false,provider:string|null=null,error='SEND_FAILED',retry=true;
  try{await spend('resend');
   const res=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'garciloga-outbox-'+m.id},body:JSON.stringify({from:m.sender,to:[m.recipient_email],subject:m.subject,text:m.body_text}),signal:AbortSignal.timeout(10000)});
   if(res.ok){const json=await res.json().catch(()=>null) as {id?:unknown}|null;if(typeof json?.id==='string'){ok=true;provider=json.id;}else error='UNCONFIRMED_PROVIDER_RESPONSE';}
   else{error='HTTP_'+res.status;retry=retryableStatus(res.status);}
  }catch(e){error=e instanceof ProviderBusy?'PROVIDER_RATE_LIMIT':'PROVIDER_TIMEOUT';}
  const done=await admin.rpc('notify_finish',{p_id:m.id,p_lease:m.lease,p_ok:ok,p_provider_id:provider,p_error:ok?null:error,p_retryable:retry});
  if(done.error)throw Error('OUTBOX_UNAVAILABLE');ok?sent++:failed++;
 }
 return {sent,failed};
}
export async function deliverConnector(admin:Admin,payload:Record<string,unknown>,fetcher:typeof fetch=fetch):Promise<JobResult>{
 const id=String(payload.connector??''),event=String(payload.event??''),text=String(payload.text??'').slice(0,500),href=String(payload.href??'/');
 const c=await admin.from('organization_connectors').select('id,provider,webhook_url,revoked_at').eq('id',id).maybeSingle();
 if(c.error)return {ok:false,error:'CONNECTOR_UNAVAILABLE',retryable:true};
 const log=(status:string,http:number|null,detail:string|null)=>admin.rpc('record_connector_delivery',{p_connector:id,p_event:event,p_status:status,p_http:http,p_detail:detail});
 if(!c.data)return {ok:true,result:{skipped:'MISSING'}};
 if(c.data.revoked_at||!allowedWebhook(c.data.provider,c.data.webhook_url)){await log('skipped',null,c.data.revoked_at?'REVOKED':'HOST_NOT_ALLOWED');return {ok:true,result:{skipped:true}};}
 const link=new URL(href.startsWith('/')?href:'/',process.env.NEXT_PUBLIC_APP_URL??'https://codezero-nine.vercel.app').toString();
 let status=0;
 try{await spend('connect');const res=await fetcher(c.data.webhook_url,{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json'},body:JSON.stringify(webhookBody(c.data.provider as Provider,text,link)),signal:AbortSignal.timeout(10000)});status=res.status;}
 catch(e){if(e instanceof ProviderBusy)throw e;await log('failed',null,'TIMEOUT');return {ok:false,error:'CONNECT_TIMEOUT',retryable:true};}
 if(status>=200&&status<300){await log('sent',status,null);return {ok:true,result:{status}};}
 await log('failed',status,'HTTP_'+status);
 return {ok:false,error:'CONNECT_HTTP_'+status,retryable:retryableStatus(status)};
}
const HANDLERS:Record<JobKind,(admin:Admin,job:Job)=>Promise<JobResult>>={
 'notify.dispatch':async admin=>{const r=await dispatchNotifications(admin);return {ok:true,result:r};},
 // B3.5: in-app reminders 30 days before an internal credential expires; idempotent per award.
 'credentials.reminders':async admin=>{const r=await admin.rpc('credential_expiry_reminders');return r.error?{ok:false,error:'CREDENTIAL_REMINDERS_FAILED',retryable:true}:{ok:true,result:{notified:r.data as number}};},
 // RV-3 EXP-ENT-04: monthly in-app reminder per overdue compliance requirement; schedule ships disabled.
 'compliance.reminders':async admin=>{const r=await admin.rpc('compliance_overdue_reminders');return r.error?{ok:false,error:'COMPLIANCE_REMINDERS_FAILED',retryable:true}:{ok:true,result:{notified:r.data as number}};},
 // RV-3 EXP-ENT-08: one webhook post per queued event; revoked or non-allowlisted connectors are skipped and logged.
 'connect.deliver':async(admin,job)=>deliverConnector(admin,job.payload),
 'connect.digest':async admin=>{const r=await admin.rpc('compliance_connect_digest');return r.error?{ok:false,error:'CONNECT_DIGEST_FAILED',retryable:true}:{ok:true,result:{queued:r.data as number}};},
 // RV-3 Connect avanzado: signed webhooks, BambooHR/HubSpot sync and personal busy-time import (schedules ship disabled).
 'webhook.deliver':async(admin,job)=>deliverWebhook(admin,job.payload),
 'integrations.sync':async(admin,job)=>runIntegrations(admin,typeof job.payload.integration==='string'?job.payload.integration:undefined),
 'calendar.import':async admin=>syncCalendars(admin),
 'finance.daily':async admin=>{const r=await runFinanceDaily(admin);return r.failed?{ok:false,error:'STEP_FAILED:'+r.failedSteps.join(','),retryable:true}:{ok:true,result:r.out};}
};
/** One runner pass: enqueue due schedules, then run claimed jobs within a time budget. */
export async function runOps(admin=createAdminSupabase(),{budgetMs=240000,now=Date.now}:{budgetMs?:number;now?:()=>number}={}){
 const started=now();const tick=await admin.rpc('ops_tick_schedules');if(tick.error)throw Error('OPS_UNAVAILABLE');
 const claimed=await admin.rpc('ops_claim',{p_kinds:Object.keys(HANDLERS),p_limit:10});if(claimed.error)throw Error('OPS_UNAVAILABLE');
 const report:{id:string;kind:string;state:string}[]=[];
 for(const job of (claimed.data??[]) as Job[]){
  const t0=now();let r:JobResult;
  if(now()-started>budgetMs)r={ok:false,error:'RUNNER_BUDGET_EXHAUSTED',retryable:true};
  else try{r=await HANDLERS[job.kind](admin,job);}catch(e){r={ok:false,error:e instanceof ProviderBusy?'PROVIDER_RATE_LIMIT:'+e.message:e instanceof Error?e.message.slice(0,200):'HANDLER_FAILED',retryable:true};}
  const fin=await admin.rpc('ops_finish',{p_job:job.id,p_lease:job.lease,p_ok:r.ok,p_error:r.ok?null:r.error,p_retryable:r.ok?true:r.retryable,p_result:r.ok?r.result??null:null,p_duration_ms:Math.max(0,Math.round(now()-t0))});
  const state=fin.error?'unknown':String(fin.data);report.push({id:job.id,kind:job.kind,state});
  if(state==='dead')await notifyDeadLetter(admin,job,r.ok?'':r.error);
 }
 return {scheduled:tick.data as number,jobs:report};
}
/** A dead-letter job emails the operations contact once per job. */
async function notifyDeadLetter(admin:Admin,job:Job,error:string){
 const to=process.env.GARCILOGA_OPS_ALERT_TO??process.env.GARCILOGA_FINANCE_ALERT_TO,from=process.env.GARCILOGA_OPS_ALERT_FROM??process.env.GARCILOGA_FINANCE_ALERT_FROM,app=process.env.NEXT_PUBLIC_APP_URL;
 if(!to||!from||!app)return;
 const msg=render('ops.dead_letter',{kind:job.kind,error,url:new URL('/internal/operations',app).toString()});
 await admin.rpc('notify_email',{p_dedupe:'ops-dead:'+job.id,p_template:'ops.dead_letter',p_category:'operations',p_user:null,p_email:to,p_sender:from,p_subject:msg.subject,p_body:msg.text});
}
export const providerOf=(kind:JobKind)=>JOB_PROVIDERS[kind];
