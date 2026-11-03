import 'server-only';
import {createAdminSupabase} from './admin';
import {refreshFinanceAlerts,deliverFinanceAlerts,todayMx} from './finance-alerts-server';
import {syncStripeBalance} from './stripe-reconciliation-server';
import {syncStripeTaxDocuments} from './stripe-tax-ledger-server';
import {querySatStatus} from './cfdi-server';
/** Daily finance pass: last 3 days from Stripe, pending SAT checks, alert refresh and digest enqueue. Each step reports separately. */
export async function runFinanceDaily(admin=createAdminSupabase()){
 const out:Record<string,unknown>={},failedSteps:string[]=[];
 if(process.env.GARCILOGA_FINANCE_ENABLED!=='1'&&process.env.GARCILOGA_INTERNAL_CENTER_ENABLED!=='1')return {out:{disabled:true},failed:false,failedSteps};
 try{const end=new Date(),start=new Date(end.getTime()-3*86400000);out.stripe=await syncStripeBalance(null,start,end,undefined,admin);}catch{out.stripe='failed';failedSteps.push('stripe');}
 try{const end=new Date(),start=new Date(end.getTime()-3*86400000);const t=await syncStripeTaxDocuments(start,end,undefined,admin);out.stripeTax={state:t.state,documents:t.documents,corrected:t.corrected.length,missing:t.missing.length};}catch{out.stripeTax='failed';failedSteps.push('stripe_tax');}
 try{
  const pending=await admin.from('finance_cfdi').select('id,issuer_rfc,receiver_rfc,total_cents,fiscal_uuid').not('fiscal_uuid','is',null).in('sat_status',['unverified','error']).order('created_at').limit(10);
  if(pending.error)throw Error();let checked=0;
  for(const c of pending.data??[]){const sat=await querySatStatus({...c,total_cents:Number(c.total_cents)});if(sat==='error')continue;
   // System-initiated status checks are recorded directly; the audit trail keeps the actor null.
   const saved=await admin.from('finance_cfdi').update({sat_status:sat,sat_checked_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',c.id);
   if(!saved.error){checked++;await admin.from('admin_audit_log').insert({actor_user_id:null,action:'finance_cfdi_sat_status_scheduled',target_type:'finance_cfdi',target_id:c.id,metadata:{sat_status:sat}});}}
  out.sat={checked};
 }catch{out.sat='failed';failedSteps.push('sat');}
 try{out.alerts=await refreshFinanceAlerts(admin);out.delivery=await deliverFinanceAlerts(admin);}catch{out.alerts='failed';failedSteps.push('alerts');}
 try{out.inApp=await notifyFinanceStaffInApp(admin);}catch{out.inApp='failed';failedSteps.push('in_app');}
 return {out,failed:failedSteps.length>0,failedSteps};
}
/** In-app channel: one notice per day for the owner and finance staff while alerts stay open. */
async function notifyFinanceStaffInApp(admin:ReturnType<typeof createAdminSupabase>){
 const open=await admin.from('finance_alerts').select('key',{count:'exact',head:true}).in('state',['pending','sending','sent','failed']);if(open.error)throw Error();
 if(!open.count)return {notified:0};
 const [owners,staff]=await Promise.all([admin.from('profiles').select('id').eq('role','owner').eq('status','active').is('deleted_at',null).limit(5),
  admin.from('platform_staff').select('user_id').eq('role_key','finance').eq('active',true).limit(50)]);if(owners.error||staff.error)throw Error();
 const users=[...new Set([...(owners.data??[]).map(r=>r.id),...(staff.data??[]).map(r=>r.user_id)])],day=todayMx();let notified=0;
 for(const u of users){const r=await admin.rpc('notify_in_app',{p_user:u,p_dedupe:'finance-alerts:'+day,p_category:'operations',p_title:`Finanzas: ${open.count} aviso${open.count===1?'':'s'} abierto${open.count===1?'':'s'}`,p_href:'/internal/finance/alerts'});if(!r.error&&r.data)notified++;}
 return {notified};
}
