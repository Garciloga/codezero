export const maxDuration=300;
import {workerAuthorized} from '../../../../lib/worker-authorization';
import {observeOperation} from '../../../../lib/operation-observability';
import {createAdminSupabase} from '../../../../lib/admin';
import {refreshFinanceAlerts,deliverFinanceAlerts} from '../../../../lib/finance-alerts-server';
import {syncStripeBalance} from '../../../../lib/stripe-reconciliation-server';
import {querySatStatus} from '../../../../lib/cfdi-server';
/** Daily: import the last 3 days from Stripe, re-check pending SAT status, refresh and send alerts. Each step reports separately. */
async function run(req:Request){
 if(!workerAuthorized(req))return new Response(null,{status:401});
 if(process.env.GARCILOGA_FINANCE_ENABLED!=='1'&&process.env.GARCILOGA_INTERNAL_CENTER_ENABLED!=='1')return Response.json({disabled:true},{headers:{'Cache-Control':'no-store'}});
 const admin=createAdminSupabase(),out:Record<string,unknown>={};let failed=false;
 try{const end=new Date(),start=new Date(end.getTime()-3*86400000);out.stripe=await syncStripeBalance(null,start,end,undefined,admin);}catch{out.stripe='failed';failed=true;}
 try{
  const pending=await admin.from('finance_cfdi').select('id,issuer_rfc,receiver_rfc,total_cents,fiscal_uuid').not('fiscal_uuid','is',null).in('sat_status',['unverified','error']).order('created_at').limit(10);
  if(pending.error)throw Error();let checked=0;
  for(const c of pending.data??[]){const sat=await querySatStatus({...c,total_cents:Number(c.total_cents)});if(sat==='error')continue;
   // System-initiated status checks are recorded directly; the audit trail keeps the actor null.
   const saved=await admin.from('finance_cfdi').update({sat_status:sat,sat_checked_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',c.id);
   if(!saved.error){checked++;await admin.from('admin_audit_log').insert({actor_user_id:null,action:'finance_cfdi_sat_status_scheduled',target_type:'finance_cfdi',target_id:c.id,metadata:{sat_status:sat}});}}
  out.sat={checked};
 }catch{out.sat='failed';failed=true;}
 try{out.alerts=await refreshFinanceAlerts(admin);out.delivery=await deliverFinanceAlerts(admin);}catch{out.alerts='failed';failed=true;}
 return Response.json(out,{status:failed?503:200,headers:{'Cache-Control':'no-store'}});
}
export const GET=observeOperation('operations',run);
