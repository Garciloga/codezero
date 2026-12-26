import 'server-only';
import {createAdminSupabase} from './admin';
import {consumeRateLimit} from './rate-limit';
import {JOB_PROVIDERS,PROVIDER_LIMITS,retryableStatus,render,type JobKind} from './ops';
import {runFinanceDaily} from './finance-daily';
import {workshopsEnabled} from './workshops';
import {dispatchMobilePush} from './mobile-push-server';
import {purgeExpiredEvidence} from './mobile-evidence-server';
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
const HANDLERS:Record<JobKind,(admin:Admin,job:Job)=>Promise<JobResult>>={
 'notify.dispatch':async admin=>{const r=await dispatchNotifications(admin);return {ok:true,result:r};},
 // B3.5: in-app reminders 30 days before an internal credential expires; idempotent per award.
 'credentials.reminders':async admin=>{const r=await admin.rpc('credential_expiry_reminders');return r.error?{ok:false,error:'CREDENTIAL_REMINDERS_FAILED',retryable:true}:{ok:true,result:{notified:r.data as number}};},
 // PR #220 · M2: remote push from the inbox queue; skipped while flags or provider keys are missing.
 'push.dispatch':async admin=>{const r=await dispatchMobilePush(admin);return {ok:true,result:r};},
 // PR #220 · M3/M12: expired or withdrawn mobile evidence leaves private storage.
 'evidence.retention':async admin=>{const r=await purgeExpiredEvidence(admin);return {ok:true,result:r};},
 // AC-08: 24 h workshop reminders (in-app + email queue); idempotent per person.
 'workshops.reminders':async admin=>{if(!workshopsEnabled())return {ok:true,result:{skipped:'WORKSHOPS_DISABLED'}};
  const sender=process.env.CODEZERO_NOTIFY_FROM??process.env.CODEZERO_INVITATION_FROM??null,app=process.env.NEXT_PUBLIC_APP_URL??null;
  const r=await admin.rpc('workshop_reminders',{p_sender:sender&&!/[\r\n]/.test(sender)?sender:null,p_app_url:app});
  return r.error?{ok:false,error:'WORKSHOP_REMINDERS_FAILED',retryable:true}:{ok:true,result:{notified:r.data as number}};},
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
 let expiredAttendanceReports=0;
 if(process.env.GARCILOGA_ATTENDANCE_REPORT_WORKER==="1" && now()-started+120000<=budgetMs){
  const expired=await admin.rpc('tt_expire_report_jobs');
  if(expired.error)throw Error('ATTENDANCE_REPORT_QUEUE_UNAVAILABLE');
  expiredAttendanceReports=expired.data as number;
  const claimed=await admin.rpc('ops_claim',{p_kinds:['attendance.report'],p_limit:1});
  if(claimed.error)throw Error('ATTENDANCE_REPORT_QUEUE_UNAVAILABLE');
  const job=(claimed.data??[])[0] as (Omit<Job,'kind'> & {kind:'attendance.report'})|undefined;
  if(job){
   const t0=now();
   const {runAttendanceReportJob}=await import('./time-tracking/attendance-report-job.mjs');
   const result=await runAttendanceReportJob(admin,job,Math.min(started+budgetMs,t0+120000),now);
   const fin=await admin.rpc('tt_finish_report_job',{
    p_job:job.id,p_lease:job.lease,p_ok:result.ok,p_error:result.ok?null:result.error,
    p_retryable:result.ok?true:result.retryable,p_result:result.ok?result.result??null:null,
    p_duration_ms:Math.max(0,Math.round(now()-t0)),
   });
   report.push({id:job.id,kind:job.kind,state:fin.error?'unknown':String(fin.data)});
  }
 }
 return {scheduled:tick.data as number,jobs:report,...(expiredAttendanceReports>0?{expiredAttendanceReports}:{})};
}
/** A dead-letter job emails the operations contact once per job. */
async function notifyDeadLetter(admin:Admin,job:Job,error:string){
 const to=process.env.GARCILOGA_OPS_ALERT_TO??process.env.GARCILOGA_FINANCE_ALERT_TO,from=process.env.GARCILOGA_OPS_ALERT_FROM??process.env.GARCILOGA_FINANCE_ALERT_FROM,app=process.env.NEXT_PUBLIC_APP_URL;
 if(!to||!from||!app)return;
 const msg=render('ops.dead_letter',{kind:job.kind,error,url:new URL('/internal/operations',app).toString()});
 await admin.rpc('notify_email',{p_dedupe:'ops-dead:'+job.id,p_template:'ops.dead_letter',p_category:'operations',p_user:null,p_email:to,p_sender:from,p_subject:msg.subject,p_body:msg.text});
}
export const providerOf=(kind:JobKind)=>JOB_PROVIDERS[kind];
