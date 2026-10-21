import 'server-only';
import {createHash} from 'node:crypto';
import {createAdminSupabase} from './admin';
import {alertCandidates,alertEmail} from './finance-alerts';
import type {FinopsContract} from './finops';
export const todayMx=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
/** Persists today's candidates. Existing keys are kept as they are, so acknowledged alerts stay acknowledged. */
export async function refreshFinanceAlerts(admin=createAdminSupabase(),today=todayMx()){
 const [contracts,obligations,payments,cfdi,payouts]=await Promise.all([
  admin.from('finops_contracts').select('*').eq('state','active').limit(1000),
  admin.from('finance_obligations').select('id,direction,counterparty,description,amount_total,amount_paid,due_date,state').eq('state','open').limit(2000),
  admin.from('finops_payments').select('invoice_id,paid_on,finops_invoices(provider,invoice_reference)').order('paid_on',{ascending:false}).limit(500),
  admin.from('finance_cfdi').select('id,issuer_name,fiscal_uuid,requires_review,sat_status,created_at,finops_invoice_id,direction').limit(2000),
  admin.from('finance_stripe_payouts').select('id,amount,currency,arrival_date,status,reconciled').order('arrival_date',{ascending:false}).limit(500)]);
 if([contracts,obligations,payments,cfdi,payouts].some(r=>r.error))throw Error('ALERT_SOURCES_UNAVAILABLE');
 const paidIds=(payments.data??[]).map(p=>p.invoice_id);
 const docs=paidIds.length?await admin.from('finance_documents').select('target_id').in('target_type',['finops_invoice','finops_payment']).in('target_id',paidIds).is('voided_at',null):{data:[],error:null};
 if(docs.error)throw Error('ALERT_SOURCES_UNAVAILABLE');
 const withCfdi=new Set((cfdi.data??[]).map(c=>c.finops_invoice_id).filter(Boolean)),withDoc=new Set((docs.data??[]).map(d=>d.target_id));
 const paidInvoices=(payments.data??[]).map(p=>{const inv=(Array.isArray(p.finops_invoices)?p.finops_invoices[0]:p.finops_invoices) as {provider:string;invoice_reference:string}|null;
  return {id:p.invoice_id,provider:inv?.provider??'Proveedor',invoice_reference:inv?.invoice_reference??'',paid_on:p.paid_on,has_cfdi:withCfdi.has(p.invoice_id),has_document:withDoc.has(p.invoice_id)};});
 const candidates=alertCandidates({today,contracts:(contracts.data??[]) as FinopsContract[],obligations:obligations.data??[],paidInvoices,cfdi:(cfdi.data??[]).filter(c=>c.direction==='received'),payouts:payouts.data??[]});
 for(let i=0;i<candidates.length;i+=200){const saved=await admin.from('finance_alerts').upsert(candidates.slice(i,i+200),{onConflict:'key',ignoreDuplicates:true});if(saved.error)throw Error('ALERTS_UNAVAILABLE');}
 // Resolved causes (paid, linked, reconciled) must not be emailed later.
 const current=new Set(candidates.map(c=>c.key)),open=await admin.from('finance_alerts').select('key').in('state',['pending','failed']).limit(2000);if(open.error)throw Error('ALERTS_UNAVAILABLE');
 const stale=(open.data??[]).map(r=>r.key).filter(k=>!current.has(k));
 for(let i=0;i<stale.length;i+=200){const done=await admin.from('finance_alerts').update({state:'suppressed'}).in('key',stale.slice(i,i+200)).in('state',['pending','failed']);if(done.error)throw Error('ALERTS_UNAVAILABLE');}
 return {candidates:candidates.length,suppressed:stale.length};
}
/** Sends one digest email per run. Delivery is opt-in; without configuration alerts stay visible in the panel. */
export async function deliverFinanceAlerts(admin=createAdminSupabase(),fetcher:typeof fetch=fetch){
 const {RESEND_API_KEY:credential,GARCILOGA_FINANCE_ALERT_TO:to,GARCILOGA_FINANCE_ALERT_FROM:from,NEXT_PUBLIC_APP_URL:app}=process.env;
 if(process.env.GARCILOGA_FINANCE_ALERT_EMAIL!=='1'||!credential||!to||!from||!app||/[\r\n]/.test(to+from)||!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(to))return {state:'not_configured' as const,sent:0};
 const claimed=await admin.rpc('finance_alert_claim',{p_limit:20});if(claimed.error)throw Error('ALERT_CLAIM_UNAVAILABLE');
 const rows=(claimed.data??[]) as {key:string;lease:string;title:string;kind:'finops_renewal';attempts:number}[];if(!rows.length)return {state:'idle' as const,sent:0};
 const email=alertEmail(rows,app),idempotency='garciloga-finance-alerts-'+createHash('sha256').update(rows.map(r=>r.key+':'+r.attempts).sort().join('|')).digest('hex').slice(0,40);
 let ok=false,provider:string|null=null,error='SEND_FAILED';
 try{const res=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json','Idempotency-Key':idempotency},body:JSON.stringify({from,to:[to],...email}),signal:AbortSignal.timeout(10000)});
  if(res.ok){const json=await res.json().catch(()=>null) as {id?:unknown}|null;if(typeof json?.id==='string'){ok=true;provider=json.id;}else error='UNCONFIRMED_PROVIDER_RESPONSE';}else error='HTTP_'+res.status;}catch{error='PROVIDER_TIMEOUT';}
 for(const r of rows)await admin.rpc('finance_alert_finish',{p_key:r.key,p_lease:r.lease,p_ok:ok,p_provider_id:provider,p_error:ok?null:error});
 return {state:ok?'sent' as const:'failed' as const,sent:ok?rows.length:0};
}
