import 'server-only';
import Stripe from 'stripe';
import {operationsEnabled} from './operations-feature';
import {createAdminSupabase} from './admin';
import {validSeatPrice,validSeatQuantity} from './seat-policy';
import {BASE_PRICES} from './modular-offers';
/** Changes only the next phase; never prorates, refunds, changes a Price or touches another schedule. */
export async function scheduleSeatRenewal(stripe:Stripe,job:{organization_id:string;subscription_id:string;desired_seats:number;contracted_seats:number;target_period_end:string;revision:number}){
 const sub=await stripe.subscriptions.retrieve(job.subscription_id,{expand:['latest_invoice']});
 const base=sub.items.data[0],plan=base?.price.id===process.env.STRIPE_STARTER_PRICE_ID?'starter':base?.price.id===process.env.STRIPE_PRO_PRICE_ID?'pro':null;
 if(sub.items.data.length!==1||!plan||!validSeatPrice(base.price,BASE_PRICES[plan])||!validSeatQuantity(job.desired_seats)||base.quantity!==job.contracted_seats||sub.pending_update||sub.cancel_at_period_end||sub.discounts.length||sub.trial_end)throw Error('BILLING_CONFIGURATION_CHANGED');
 const boundary=Math.floor(Date.parse(job.target_period_end)/1000);
 if(base.current_period_end!==boundary||boundary<=Date.now()/1000+300)throw Error('RENEWAL_LOCKED');
 const invoices=await stripe.invoices.list({subscription:sub.id,limit:10});
 if(invoices.data.some(i=>i.period_start>=boundary&&i.status!=='draft'&&i.status!=='void'))throw Error('RENEWAL_LOCKED');
 let schedule:Stripe.SubscriptionSchedule;
 if(sub.schedule){schedule=await stripe.subscriptionSchedules.retrieve(typeof sub.schedule==='string'?sub.schedule:sub.schedule.id);if(schedule.metadata?.garciloga_org!==job.organization_id||schedule.phases.length>2)throw Error('EXISTING_SCHEDULE');}
 else schedule=await stripe.subscriptionSchedules.create({from_subscription:sub.id,metadata:{garciloga_org:job.organization_id}},{idempotencyKey:'garciloga-renewal-schedule-'+sub.id});
 const taxRates=(sub.default_tax_rates??[]).map(t=>t.id);
 return stripe.subscriptionSchedules.update(schedule.id,{
  end_behavior:'release',proration_behavior:'none',metadata:{garciloga_org:job.organization_id,garciloga_revision:String(job.revision)},
  phases:[{start_date:schedule.current_phase?.start_date??base.current_period_start,end_date:boundary,items:[{price:base.price.id,quantity:job.contracted_seats}],default_tax_rates:taxRates,proration_behavior:'none'},
   {start_date:boundary,duration:{interval:'month',interval_count:1},items:[{price:base.price.id,quantity:job.desired_seats}],default_tax_rates:taxRates,proration_behavior:'none'}]
 },{idempotencyKey:`garciloga-renewal-${job.organization_id}-${job.revision}`});
}
export async function processCompanyRenewals(limit=5){
 const admin=createAdminSupabase();let processed=0;
 // Financial execution is a separate release gate; the full code is deployed without bypassing Stripe Test acceptance.
 if(!operationsEnabled()||process.env.GARCILOGA_SEAT_RENEWALS_ENABLED!=='1'||!process.env.STRIPE_SECRET_KEY)return {processed,enabled:false};
 const stripe=new Stripe(process.env.STRIPE_SECRET_KEY,{timeout:20000,maxNetworkRetries:1});
 for(let i=0;i<limit;i++){
  const claimed=await admin.rpc('claim_company_renewal');if(claimed.error)throw Error('RENEWAL_QUEUE_UNAVAILABLE');const job=claimed.data?.[0];if(!job)break;
  let schedule:string|null=null,error:string|null=null;
  try{if(!job.subscription_id)throw Error('MANUAL_CONTRACT');schedule=(await scheduleSeatRenewal(stripe,job)).id;}
  catch(e){error=e instanceof Error&&['MANUAL_CONTRACT','EXISTING_SCHEDULE','BILLING_CONFIGURATION_CHANGED','RENEWAL_LOCKED'].includes(e.message)?e.message:'PROVIDER_UNAVAILABLE';}
  const saved=await admin.rpc('finish_company_renewal',{p_org:job.organization_id,p_lease:job.lease,p_schedule:schedule,p_error:error});if(saved.error)throw Error('RENEWAL_RESULT_UNAVAILABLE');processed++;
 }
 return {processed,enabled:true};
}
export async function applyDueDepartures(limit=50){
 const admin=createAdminSupabase();
 const refreshed=await admin.rpc('refresh_advanced_company_renewals');if(refreshed.error)throw Error('RENEWAL_PERIOD_UNAVAILABLE');
 const {data,error}=await admin.from('company_departures').select('id').in('state',['scheduled','attention']).lte('effective_at',new Date().toISOString()).order('effective_at').limit(limit);if(error)throw Error('DEPARTURES_UNAVAILABLE');
 let applied=0,attention=0;
 for(const row of data??[]){const done=await admin.rpc('apply_company_departure',{p_id:row.id});if(done.error){attention++;await admin.from('company_departures').update({state:'attention'}).eq('id',row.id).eq('state','scheduled');}else applied++;}
 return {applied,attention};
}
