import 'server-only';
import {createAdminSupabase} from './admin';
import {finopsSummary,type FinopsContract} from './finops';
import {METRICS,monthBounds,lastMonths,ledgerByMonth,stripeTotals,rate,toCents,type MetricValue} from './command-center';
type Admin=ReturnType<typeof createAdminSupabase>;
const CAP=5000;
const iso=(d:Date)=>d.toISOString();
/** Reads every metric independently: one failing source yields «sin datos» for its metrics, never a zero. */
export async function loadCommandCenter(admin:Admin=createAdminSupabase(),now=new Date()){
 const values=new Map<string,MetricValue>();const errors:string[]=[];
 const set=(id:string,value:number|null,asOf:string|null,extra:Partial<MetricValue>={})=>values.set(id,{id,value,asOf,...extra});
 const day=86400000,d30=iso(new Date(now.getTime()-30*day)),d7=iso(new Date(now.getTime()-7*day));
 const yesterday=new Date(now.getTime()-day).toISOString().slice(0,10),weekStart=new Date(now.getTime()-7*day).toISOString().slice(0,10);
 const months=lastMonths(now,6),{start}=monthBounds(now);
 async function step(name:string,ids:string[],fn:()=>Promise<void>){try{await fn();}catch{errors.push(name);for(const id of ids)if(!values.has(id))set(id,null,null,{note:'Fuente no disponible'});}}
 const count=async(q:PromiseLike<{count:number|null;error:unknown}>)=>{const r=await q;if(r.error)throw Error();return r.count??0;};
 let trend:{month:string;income:number;expense:number}[]=[];
 await Promise.all([
  step('ledger',['revenue_mtd','expenses_mtd','margin_mtd'],async()=>{
   const r=await admin.from('finance_entries').select('operation_date,kind,amount_net,status,created_at').gte('operation_date',months[0]+'-01').order('created_at',{ascending:false}).limit(CAP+1);if(r.error)throw Error();
   const rows=(r.data??[]).slice(0,CAP),partial=(r.data??[]).length>CAP,last=rows[0]?.created_at??null;
   trend=ledgerByMonth(rows,months);const cur=ledgerByMonth(rows.filter(x=>x.operation_date>=start),[months[5]])[0];
   set('revenue_mtd',cur.income,last,{partial});set('expenses_mtd',cur.expense,last,{partial});set('margin_mtd',cur.income-cur.expense,last,{partial});
  }),
  step('finops',['commitments_monthly'],async()=>{const r=await admin.from('finops_contracts').select('*').eq('state','active').limit(1000);if(r.error)throw Error();
   const s=finopsSummary((r.data??[]) as FinopsContract[],now.toISOString().slice(0,10));set('commitments_monthly',s.monthlyEquivalentCents,null,s.unknownFX?{note:`${s.unknownFX} servicio(s) en USD sin tipo de cambio`}:{});}),
  step('obligations',['payables_open','receivables_open'],async()=>{const r=await admin.from('finance_obligations').select('direction,amount_total,amount_paid,due_date').eq('state','open').limit(CAP);if(r.error)throw Error();
   let pay=0,rec=0,overdue=0;const today=now.toISOString().slice(0,10);
   for(const o of r.data??[]){const left=toCents(o.amount_total)-toCents(o.amount_paid);if(left<=0)continue;if(o.direction==='payable'){pay+=left;if(o.due_date<today)overdue++;}else rec+=left;}
   set('payables_open',pay,null,overdue?{note:`${overdue} vencida(s)`}:{});set('receivables_open',rec,null);}),
  step('stripe',['stripe_net_30d','stripe_fees_30d'],async()=>{
   const [t,run]=await Promise.all([admin.from('finance_stripe_balance_transactions').select('type,reporting_category,amount,fee,net,currency').gte('created_at',d30).limit(CAP+1),
    admin.from('finance_stripe_sync_runs').select('finished_at').in('state',['completed','partial']).order('finished_at',{ascending:false}).limit(1)]);
   if(t.error||run.error)throw Error();const s=stripeTotals((t.data??[]).slice(0,CAP));const asOf=run.data?.[0]?.finished_at??null;
   // Without a finished import there is no evidence the zero is real.
   set('stripe_net_30d',asOf?s.net:null,asOf,{partial:(t.data??[]).length>CAP});set('stripe_fees_30d',asOf?s.fees:null,asOf);}),
  step('alerts',['finance_alerts_open'],async()=>{const [n,last]=await Promise.all([count(admin.from('finance_alerts').select('key',{count:'exact',head:true}).in('state',['pending','sending','sent','failed'])),
   admin.from('ops_jobs').select('finished_at').eq('kind','finance.daily').eq('state','succeeded').order('finished_at',{ascending:false}).limit(1)]);if(last.error)throw Error();
   set('finance_alerts_open',n,last.data?.[0]?.finished_at??null);}),
  step('profiles',['users_active','users_new_30d','paid_accounts'],async()=>{
   const base=()=>admin.from('profiles').select('id',{count:'exact',head:true}).eq('status','active').is('deleted_at',null);
   const [a,n,p]=await Promise.all([count(base()),count(base().gte('created_at',d30)),count(base().neq('plan_name','free').in('billing_status',['active','trialing']))]);
   set('users_active',a,null);set('users_new_30d',n,null);set('paid_accounts',p,null);}),
  step('companies',['companies_active','members_active'],async()=>{const [c,m]=await Promise.all([count(admin.from('organizations').select('id',{count:'exact',head:true}).eq('active',true)),count(admin.from('organization_memberships').select('user_id',{count:'exact',head:true}).eq('active',true))]);
   set('companies_active',c,null);set('members_active',m,null);}),
  step('usage',['dau_yesterday','wau'],async()=>{const r=await admin.from('platform_usage_daily').select('user_id,day,last_seen').gte('day',weekStart).lte('day',yesterday).limit(20001);if(r.error)throw Error();
   const rows=(r.data??[]).slice(0,20000),last=rows.reduce<string|null>((m,x)=>!m||x.last_seen>m?x.last_seen:m,null);
   set('dau_yesterday',new Set(rows.filter(x=>x.day===yesterday).map(x=>x.user_id)).size,last,{partial:(r.data??[]).length>20000});set('wau',new Set(rows.map(x=>x.user_id)).size,last);}),
  step('learning',['lessons_completed_30d','credentials_30d'],async()=>{const [l,c,d]=await Promise.all([count(admin.from('lesson_progress').select('id',{count:'exact',head:true}).gte('completed_at',d30)),
   count(admin.from('certificates').select('id',{count:'exact',head:true}).gte('issued_at',d30)),count(admin.from('issued_block_diplomas').select('id',{count:'exact',head:true}).gte('issued_at',d30))]);
   set('lessons_completed_30d',l,null);set('credentials_30d',c+d,null);}),
  step('labs',['lab_attempts_30d','lab_mastery_30d'],async()=>{const r=await admin.from('activity_attempts').select('correct,total,created_at').eq('activity_kind','tool_lab').gte('created_at',d30).order('created_at',{ascending:false}).limit(CAP+1);if(r.error)throw Error();
   const rows=(r.data??[]).slice(0,CAP),partial=(r.data??[]).length>CAP,last=rows[0]?.created_at??null;
   set('lab_attempts_30d',rows.length,last,{partial});set('lab_mastery_30d',rate(rows.filter(x=>x.correct===x.total).length,rows.length),last,{partial});}),
  step('onboarding',['onboarding_confirmed_30d'],async()=>{const r=await admin.from('onboarding_milestone_confirmations').select('confirmed_at').is('revoked_at',null).gte('confirmed_at',d30).order('confirmed_at',{ascending:false}).limit(CAP+1);if(r.error)throw Error();
   const rows=(r.data??[]).slice(0,CAP);set('onboarding_confirmed_30d',rows.length,rows[0]?.confirmed_at??null,{partial:(r.data??[]).length>CAP});}),
  step('support',['tickets_open','tickets_new_7d'],async()=>{const [o,n]=await Promise.all([count(admin.from('support_tickets').select('id',{count:'exact',head:true}).is('resolved_at',null).is('closed_at',null)),count(admin.from('support_tickets').select('id',{count:'exact',head:true}).gte('created_at',d7))]);
   set('tickets_open',o,null);set('tickets_new_7d',n,null);}),
  step('ops',['jobs_dead','job_failure_rate_7d'],async()=>{const [dead,att,last]=await Promise.all([count(admin.from('ops_jobs').select('id',{count:'exact',head:true}).eq('state','dead')),
   admin.from('ops_job_attempts').select('ok').gte('finished_at',d7).limit(CAP),admin.from('ops_job_attempts').select('finished_at').order('finished_at',{ascending:false}).limit(1)]);
   if(att.error||last.error)throw Error();const asOf=last.data?.[0]?.finished_at??null,a=att.data??[];
   set('jobs_dead',dead,asOf);set('job_failure_rate_7d',rate(a.filter(x=>!x.ok).length,a.length),asOf);}),
  step('mail',['email_delivery_7d'],async()=>{const r=await admin.from('notification_outbox').select('state').gte('sent_at',d7).limit(CAP);if(r.error)throw Error();
   const sent=(r.data??[]).filter(x=>['sent','delivered','delayed','bounced','complained'].includes(x.state));set('email_delivery_7d',rate(sent.filter(x=>x.state==='delivered').length,sent.length),null,{note:`${sent.length} enviado(s)`});}),
  step('bi',['bi_refresh_age'],async()=>{const r=await admin.from('bi_refresh_runs').select('finished_at').eq('status','succeeded').order('finished_at',{ascending:false}).limit(1);if(r.error)throw Error();
   const f=r.data?.[0]?.finished_at;set('bi_refresh_age',f?Math.floor((now.getTime()-Date.parse(f))/3600000):null,f??null);}),
 ]);
 for(const m of METRICS)if(!values.has(m.id))set(m.id,null,null);
 return {values,trend,errors,generatedAt:now.toISOString()};
}
