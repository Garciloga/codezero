import 'server-only';
import Stripe from 'stripe';
import {paidCycleSeatInvoice} from './company-lifecycle-policy.mjs';
import {recordOperationEvent} from './operation-observability';
import {createAdminSupabase} from './admin';
import {monthlyPriceBinding} from './billing-currency';
import {validSeatPrice,validSeatQuantity} from './seat-policy';
export async function syncSeatSubscription(stripe:Stripe,subscription:Stripe.Subscription,deleted=false){
 const admin=createAdminSupabase();
 let {data:order,error}=await admin.from('company_seat_orders').select('id,organization_id,stripe_subscription_id,stripe_customer_id,free_organization_id,free_upgrade_currency').eq('stripe_subscription_id',subscription.id).maybeSingle();if(error)throw error;
 if(!order&&subscription.metadata?.garciloga_seat_order){
  const lookup=await admin.from('company_seat_orders').select('id,organization_id,stripe_subscription_id,stripe_customer_id,free_organization_id,free_upgrade_currency').eq('id',subscription.metadata.garciloga_seat_order).maybeSingle();if(lookup.error)throw lookup.error;order=lookup.data;
 }
 if(!order)return false;
 const customer=typeof subscription.customer==='string'?subscription.customer:subscription.customer.id;
 if(order.stripe_subscription_id&&order.stripe_subscription_id!==subscription.id||order.stripe_customer_id&&order.stripe_customer_id!==customer)throw Error('SEAT_OWNER_MISMATCH');
 // Preserve already paid capacity while Stripe awaits a quantity-change payment.
 if(subscription.pending_update)return true;
 const base=subscription.items.data.find(item=>monthlyPriceBinding(item.price.id));
 const binding=base&&monthlyPriceBinding(base.price.id);
 // A Free upgrade may only consume the Stripe subscription bound to the same
 // owner-authorized order, currency and Free tenant. Metadata alone grants nothing.
 if(order.free_organization_id){
  if(subscription.metadata?.free_organization_upgrade!==order.free_organization_id||
   subscription.metadata?.garciloga_seat_order!==order.id||
   (binding&&order.free_upgrade_currency!==binding.currency))
   throw Error('FREE_UPGRADE_STRIPE_BINDING_MISMATCH');
 }
 const plan=binding?.plan??'pro';
 if(!base||!binding||!validSeatQuantity(base.quantity)||!validSeatPrice(base.price,binding.cents,binding.currency)){
  // A metadata-only event during first migration still has the personal quantity.
  // An existing company with invalid billing must lose access instead of retaining old capacity.
  if(order.organization_id){const revoked=await admin.from('organization_contracts').update({active:false,updated_at:new Date().toISOString()}).eq('organization_id',order.organization_id);if(revoked.error)throw revoked.error;}
  return true;
 }
 const latest=typeof subscription.latest_invoice==='string'?await stripe.invoices.retrieve(subscription.latest_invoice):subscription.latest_invoice;
 const active=!deleted&&['active','trialing'].includes(subscription.status);
 const paid=latest?.status==='paid';
 const periodEnd=base.current_period_end;
 const result=await admin.rpc('sync_company_seat_renewal',{p_order:order.id,p_subscription:subscription.id,p_customer:customer,p_plan:plan,p_seats:base.quantity,p_until:new Date(periodEnd*1000).toISOString(),p_active:active,p_paid:paid,p_start:new Date(base.current_period_start*1000).toISOString(),p_invoice:latest?.id??null,p_cycle:paidCycleSeatInvoice(latest,base,subscription.id)});
 if(result.error)throw result.error;
 if(result.data){const job=await admin.from('company_renewal_jobs').select('last_error').eq('organization_id',result.data).maybeSingle();if(job.data?.last_error==='INVOICE_QUANTITY_MISMATCH')await recordOperationEvent('payment',503);}
 return true;
}
