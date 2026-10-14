import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {BASE_PRICES} from './modular-offers';
import {validSeatPrice,validSeatQuantity} from './seat-policy';
export async function syncSeatSubscription(stripe:Stripe,subscription:Stripe.Subscription,deleted=false){
 const admin=createAdminSupabase();
 let {data:order,error}=await admin.from('company_seat_orders').select('id,requester_id,organization_id,stripe_subscription_id,stripe_customer_id').eq('stripe_subscription_id',subscription.id).maybeSingle();if(error)throw error;
 if(!order&&subscription.metadata?.garciloga_seat_order){
  const lookup=await admin.from('company_seat_orders').select('id,requester_id,organization_id,stripe_subscription_id,stripe_customer_id').eq('id',subscription.metadata.garciloga_seat_order).maybeSingle();if(lookup.error)throw lookup.error;
  // The order ID alone is not proof that this subscription belongs to its
  // original requester: enforce the identity sent by server-side Checkout.
  if(lookup.data && (!subscription.metadata.user_id ||
      lookup.data.requester_id!==subscription.metadata.user_id))
    throw Error('SEAT_ORDER_REQUESTER_MISMATCH');
  order=lookup.data;
 }
 if(!order)return false;
 const customer=typeof subscription.customer==='string'?subscription.customer:subscription.customer.id;
 if(order.stripe_subscription_id&&order.stripe_subscription_id!==subscription.id||order.stripe_customer_id&&order.stripe_customer_id!==customer)throw Error('SEAT_OWNER_MISMATCH');
 // A delayed Stripe event for a replaced subscription must not modify a
 // newer enterprise contract. This read guard is defense in depth; the
 // matching draft RPC migration enforces this invariant under row lock.
 if(order.organization_id){
  const linked=await admin.from('organization_contracts').select('reference')
   .eq('organization_id',order.organization_id).maybeSingle();
  if(linked.error)throw linked.error;
  if(!linked.data||linked.data.reference!==subscription.id)
   throw Error('SEAT_CONTRACT_SUBSCRIPTION_MISMATCH');
 }
 // Preserve paid capacity only while an ACTIVE subscription awaits a
 // quantity-change payment. A deleted/canceled subscription must never retain
 // organizational access just because its snapshot carries pending_update.
 if(subscription.pending_update&&!deleted&&['active','trialing'].includes(subscription.status))return true;
 // Multiple base prices make the paid plan and seat entitlement ambiguous.
 const baseItems=subscription.items.data.filter(item=>[process.env.STRIPE_STARTER_PRICE_ID,process.env.STRIPE_PRO_PRICE_ID].includes(item.price.id));
 const base=baseItems.length===1?baseItems[0]:null;
 const plan=base?.price.id===process.env.STRIPE_STARTER_PRICE_ID?'starter':'pro';
 if(!base||!validSeatQuantity(base.quantity)||!validSeatPrice(base.price,BASE_PRICES[plan])){
  // A metadata-only event during first migration still has the personal quantity.
  // An existing company with invalid billing must lose access instead of retaining old capacity.
  if(order.organization_id){
   const revoked=await admin.from('organization_contracts')
    .update({active:false,updated_at:new Date().toISOString()},{count:'exact'})
    .eq('organization_id',order.organization_id).eq('reference',subscription.id);
   if(revoked.error)throw revoked.error;
   if(revoked.count!==1)throw Error('SEAT_CONTRACT_LINK_CHANGED');
  }
  return true;
 }
 const latest=typeof subscription.latest_invoice==='string'?await stripe.invoices.retrieve(subscription.latest_invoice):subscription.latest_invoice;
 const active=!deleted&&['active','trialing'].includes(subscription.status);
 const paid=latest?.status==='paid';
 const periodEnd=base.current_period_end;
 const result=await admin.rpc('sync_company_seat_subscription',{p_order:order.id,p_subscription:subscription.id,p_customer:customer,p_plan:plan,p_seats:base.quantity,p_until:new Date(periodEnd*1000).toISOString(),p_active:active,p_paid:paid});
 if(result.error)throw result.error;
 return true;
}
