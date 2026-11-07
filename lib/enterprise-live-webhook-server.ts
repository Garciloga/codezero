import 'server-only';
import type Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {enterpriseModularLiveWebhooksEnabled} from './enterprise-modular-live-stripe-preflight.ts';
import {enterpriseLiveCheckoutSelection} from './enterprise-live-checkout-policy.ts';
import {enterprisePaidTermValid} from './enterprise-live-term-policy.ts';

type Admin=ReturnType<typeof createAdminSupabase>;
const flow='enterprise-live-v1';
const acceptedEvents=new Set([
 'checkout.session.completed','checkout.session.async_payment_succeeded',
 'invoice.paid','invoice.payment_failed',
 'customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'
]);
const ref=(v:{id:string}|string|null|undefined):string|null=>
 typeof v==='string'?v:v?.id??null;
function invoiceSubscriptionId(invoice:Stripe.Invoice):string|null{
 const a=invoice as unknown as {
  parent?:{subscription_details?:{subscription?:string|{id:string}}};
  subscription?:string|{id:string};
 };
 return ref(a.parent?.subscription_details?.subscription??a.subscription??null);
}
function invoiceLines(invoice:Stripe.Invoice){
 const i=invoice as unknown as {lines?:{data?:Array<{
  amount:number;quantity?:number|null;period?:{start:number;end:number};
  price?:{id:string}|null;
  pricing?:{price_details?:{price?:string|null}}|null;
 }>}};
 return i.lines?.data??[];
}
async function verifiedInvoiceContext(stripe:Stripe,admin:Admin,event:Stripe.Event){
 const e=event.data.object as Stripe.Invoice;
 if(e.object!=='invoice'||!e.id)return null;
 const invoice=await stripe.invoices.retrieve(e.id);
 if(invoice.livemode!==true||event.livemode!==true)
  throw Error('ENTERPRISE_EVENT_NOT_LIVE');
 const subId=invoiceSubscriptionId(invoice);
 if(!subId)return null;
 const sub=await stripe.subscriptions.retrieve(subId);
 if(sub.metadata?.garciloga_billing!==flow)return null;
 const {organization_id:org,order_id:orderId,price_id:priceId,
  seat_count:quantityText,period_subtotal_cents:subtotalText,sku_key:sku,billing_interval:interval}=sub.metadata;
 if(!org||!orderId||!priceId||!quantityText||!subtotalText||!sku)
  throw Error('ENTERPRISE_EVENT_METADATA_INVALID');
 const {data:order,error}=await admin.from('enterprise_live_order_intents')
  .select('id,organization_id,requester_id,sku_key,price_id,quantity,annual_unit_amount_cents,billing_interval,expected_subtotal_cents,status,stripe_checkout_id,stripe_subscription_id,stripe_customer_id')
  .eq('id',orderId).eq('organization_id',org).maybeSingle();
 if(error||!order)throw Error('ENTERPRISE_ORDER_NOT_FOUND');
 const validated=enterpriseLiveCheckoutSelection({sku:priceId,seats:Number(quantityText)});
 if(order.organization_id!==org||order.id!==orderId||
    order.price_id!==priceId||order.sku_key!==sku||
    order.sku_key!==validated.lookupKey||order.quantity!==validated.quantity||
    order.billing_interval!==validated.interval||interval!==validated.interval||
    order.annual_unit_amount_cents!==validated.unitAmountCents||
    order.expected_subtotal_cents!==validated.subtotalCents||
    subtotalText!==String(validated.subtotalCents)||
    !order.stripe_checkout_id||!['checkout_created','paid','past_due','payment_review'].includes(order.status))
  throw Error('ENTERPRISE_EVENT_ORDER_MISMATCH');
 if(sub.items.data.length!==1)throw Error('ENTERPRISE_SUBSCRIPTION_ITEMS_INVALID');
 const item=sub.items.data[0];
 const price=item.price;
 const customer=ref(sub.customer);
 if(!customer||!price.livemode||price.id!==priceId||
    price.currency!=='mxn'||price.unit_amount!==validated.unitAmountCents||
    price.recurring?.interval!==validated.interval||(price.recurring.interval_count??1)!==1||
    item.quantity!==validated.quantity||
    (order.stripe_subscription_id&&order.stripe_subscription_id!==subId)||
    (order.stripe_customer_id&&order.stripe_customer_id!==customer)||
    ref(invoice.customer)!==customer||invoice.currency!=='mxn')
  throw Error('ENTERPRISE_EVENT_PRICE_OR_TENANT_MISMATCH');
 return {invoice,sub,item,order,customer,validated};
}

/**
 * Only called from the existing Stripe SIGNED webhook.
 * A paid invoice is immutable evidence, NOT a license grant.
 * Return false for all other flows so existing billing remains untouched.
 */
export async function handleEnterpriseLiveStripeEvent(
 stripe:Stripe,admin:Admin,event:Stripe.Event
):Promise<boolean>{
 if(!enterpriseModularLiveWebhooksEnabled())return false;
 if(!event.livemode||!acceptedEvents.has(event.type))return false;
 if(event.type==='invoice.paid'||event.type==='invoice.payment_failed'){
  const ctx=await verifiedInvoiceContext(stripe,admin,event);
  if(!ctx)return false;
  const {invoice,sub,item,order,customer,validated}=ctx;
  if(event.type==='invoice.paid'){
   if(invoice.status!=='paid')
    throw Error('ENTERPRISE_INVOICE_NOT_PAID');
   const lines=invoiceLines(invoice);
   const positive=lines.filter(l=>l.amount>0);
   if(positive.length!==1||lines.length!==1)
    throw Error('ENTERPRISE_INVOICE_LINES_INVALID');
   const line=positive[0];
   const linePrice=line.price?.id??line.pricing?.price_details?.price;
   if(linePrice!==order.price_id||line.quantity!==validated.quantity||
      line.amount!==validated.subtotalCents)
    throw Error('ENTERPRISE_INVOICE_LINE_MISMATCH');
   const subtotal=invoice.subtotal??-1, total=invoice.total??-1;
   if(subtotal!==validated.subtotalCents||total<subtotal||
      total>Math.ceil(subtotal*1.25)||invoice.amount_paid!==total)
    throw Error('ENTERPRISE_INVOICE_TOTAL_MISMATCH');
   const until=line.period?.end??item.current_period_end;
   const start=line.period?.start;
   if(!enterprisePaidTermValid(start,until,validated.interval,Math.floor(Date.now()/1000)))
    throw Error('ENTERPRISE_INVOICE_TERM_INVALID');
   const {data,error}=await admin.rpc('enterprise_live_record_paid_invoice',{
    p_event_id:event.id,p_invoice_id:invoice.id,p_order_id:order.id,
    p_organization_id:order.organization_id,p_subscription_id:sub.id,
    p_customer_id:customer,p_price_id:order.price_id,
    p_quantity:validated.quantity,p_unit_cents:validated.unitAmountCents,
    p_subtotal_cents:validated.subtotalCents,
    p_total_cents:total,p_amount_paid_cents:invoice.amount_paid,
    p_period_end:new Date(until*1000).toISOString()
   });
   if(error||!['recorded_no_entitlements','duplicate'].includes(String(data)))
    throw Error('ENTERPRISE_PAID_RECEIPT_UNAVAILABLE');
   // Grant ONLY rights explicitly certified and linked to this paid invoice.
   // A revoked/unknown SKU fails closed and returns 503 for Stripe retry.
   const grant=await admin.rpc('enterprise_live_apply_paid_license',{
    p_invoice_id:invoice.id,
    p_stripe_event_id:event.id,
    p_event_created:event.created
   });
   if(grant.error||grant.data!=='license_active')
    throw Error('ENTERPRISE_LICENSE_DELIVERY_UNAVAILABLE');
  }else{
   const {error}=await admin.from('enterprise_live_order_intents')
    .update({status:'past_due',updated_at:new Date().toISOString()})
    .eq('id',order.id).eq('organization_id',order.organization_id)
    .in('status',['checkout_created','paid','past_due']);
   if(error)throw Error('ENTERPRISE_FAILED_PAYMENT_RECORD_UNAVAILABLE');
  }
  return true;
 }
 const obj=event.data.object as {
  object?:string;id?:string;subscription?:string|{id:string};
  metadata?:Record<string,string>;
 };
 let id:string|null=null;
 if(obj.object==='subscription')id=obj.id??null;
 else if(obj.object==='checkout.session')id=ref(obj.subscription);
 if(!id)return false;
 const sub=await stripe.subscriptions.retrieve(id);
 if(sub.metadata?.garciloga_billing!==flow)return false;
 const org=sub.metadata.organization_id,orderId=sub.metadata.order_id;
 if(!org||!orderId)throw Error('ENTERPRISE_EVENT_METADATA_INVALID');
 const {data:order,error}=await admin.from('enterprise_live_order_intents')
   .select('id,status,organization_id,stripe_checkout_id')
   .eq('id',orderId).eq('organization_id',org).maybeSingle();
 if(error||!order||!order.stripe_checkout_id)
  throw Error('ENTERPRISE_EVENT_ORDER_UNVERIFIED');
 if(obj.object==='checkout.session'&&obj.id!==order.stripe_checkout_id)
  throw Error('ENTERPRISE_EVENT_CHECKOUT_MISMATCH');
 // No grant from checkout redirects, subscription state or unverified events.
 if(event.type==='customer.subscription.deleted'){
  // A verified Stripe cancellation revokes this order's enterprise grants
  // only. Never change commercial-v1 entitlements or internal owner rights.
  if(order.status==='paid'||order.status==='past_due'){
   const result=await admin.rpc('enterprise_live_revoke_license',{
    p_order_id:orderId,p_subscription_id:sub.id,
    p_stripe_event_id:event.id,p_event_created:event.created
   });
   if(result.error||!['license_revoked','stale'].includes(String(result.data)))
    throw Error('ENTERPRISE_LICENSE_REVOCATION_UNAVAILABLE');
  }else{
   const {error:err}=await admin.from('enterprise_live_order_intents')
    .update({status:'canceled',updated_at:new Date().toISOString()})
    .eq('id',orderId).eq('organization_id',org)
    .in('status',['reserved','checkout_created','payment_review']);
   if(err)throw Error('ENTERPRISE_CANCELLATION_RECORD_UNAVAILABLE');
  }
 }
 return true;
}
