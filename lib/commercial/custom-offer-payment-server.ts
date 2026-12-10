import 'server-only';
import type Stripe from 'stripe';
import {prepareCustomOfferPostSale} from './custom-offer-post-sale-server';
import {createAdminSupabase} from '../admin';
import {isUuid,workspaceProductionEnabled} from '../workspace-sandbox';
import catalog from './pricing-360-v2.json';
import {CUSTOM_OFFER_FLOW,verifyCustomOfferPaidInvoice,type CustomOffer,type CustomOfferInterval} from './custom-offer-policy.mjs';

type Admin=ReturnType<typeof createAdminSupabase>;
const catalogKeys=catalog.modules.map(m=>m.key);
const ref=(value:string|{id:string}|null|undefined)=>typeof value==='string'?value:value?.id;
const invoiceSubscription=(invoice:Stripe.Invoice)=>ref(invoice.parent?.subscription_details?.subscription ??
 (invoice as unknown as {subscription?:string|{id:string}}).subscription);
type Order={offer_id:string;organization_id:string;requester_id:string;billing_interval:CustomOfferInterval;
 state:string;stripe_checkout_id:string|null;stripe_price_id:string|null;stripe_subscription_id:string|null;stripe_customer_id:string|null};
function verifyMetadata(meta:Stripe.Metadata|null|undefined,order:Order,offer:CustomOffer){
 const subtotal=offer.monthlySeatCents*offer.seats*(order.billing_interval==='year'?12:1);
 if(meta?.garciloga_billing!==CUSTOM_OFFER_FLOW||meta.offer_id!==offer.id||
  meta.organization_id!==order.organization_id||meta.requester_id!==order.requester_id||
  meta.billing_interval!==order.billing_interval||meta.seat_count!==String(offer.seats)||
  meta.period_subtotal_cents!==String(subtotal))throw Error('CUSTOM_OFFER_EVENT_METADATA_MISMATCH');
}
async function readOrder(admin:Admin,id:string){
 if(!isUuid(id))throw Error('CUSTOM_OFFER_EVENT_ID_INVALID');
 const [order,offer]=await Promise.all([
  admin.from('custom_commercial_offer_orders').select('offer_id,organization_id,requester_id,billing_interval,state,stripe_checkout_id,stripe_price_id,stripe_subscription_id,stripe_customer_id').eq('offer_id',id).maybeSingle(),
  admin.from('custom_commercial_offers').select('id,owner_id,company_name,core_modules,extra_modules,monthly_seat_cents,seats,state,expires_at').eq('id',id).maybeSingle()
 ]);
 if(order.error||offer.error||!order.data||!offer.data)throw Error('CUSTOM_OFFER_EVENT_ORDER_UNAVAILABLE');
 const q=offer.data;
 return {order:order.data as Order,offer:{id:q.id,ownerId:q.owner_id,companyName:q.company_name,
  coreModules:q.core_modules,extraModules:q.extra_modules,monthlySeatCents:q.monthly_seat_cents,
  seats:q.seats,state:q.state,expiresAt:q.expires_at} as CustomOffer};
}
/** Initial invoice may arrive before checkout.session.completed. Re-fetch the
 * checkout previously persisted by our server; never derive the tenant from
 * Stripe metadata alone. Renewal uses the same immutable binding.
 */
async function verifiedBinding(stripe:Stripe,admin:Admin,sub:Stripe.Subscription){
 const {order,offer}=await readOrder(admin,sub.metadata.offer_id);
 verifyMetadata(sub.metadata,order,offer);
 if(!sub.livemode||!order.stripe_checkout_id||!order.stripe_price_id||
    !['checkout_created','paid','past_due'].includes(order.state))throw Error('CUSTOM_OFFER_EVENT_ORDER_INVALID');
 const customer=ref(sub.customer);
 if(!customer||(order.stripe_subscription_id&&order.stripe_subscription_id!==sub.id)||
    (order.stripe_customer_id&&order.stripe_customer_id!==customer))throw Error('CUSTOM_OFFER_SUBSCRIPTION_MISMATCH');
 const checkout=await stripe.checkout.sessions.retrieve(order.stripe_checkout_id);
 verifyMetadata(checkout.metadata,order,offer);
 if(checkout.id!==order.stripe_checkout_id||!checkout.livemode||checkout.mode!=='subscription'||
    checkout.status!=='complete'||checkout.payment_status!=='paid'||checkout.client_reference_id!==offer.id||
    ref(checkout.subscription)!==sub.id||ref(checkout.customer)!==customer||
    checkout.automatic_tax?.enabled!==true)
  throw Error('CUSTOM_OFFER_CHECKOUT_UNVERIFIED');
 const lines=await stripe.checkout.sessions.listLineItems(checkout.id,{limit:2});
 if(lines.has_more||lines.data.length!==1||lines.data[0].price?.id!==order.stripe_price_id||
    lines.data[0].quantity!==offer.seats||
    lines.data[0].amount_subtotal!==offer.monthlySeatCents*offer.seats*(order.billing_interval==='year'?12:1))
   throw Error('CUSTOM_OFFER_CHECKOUT_LINE_MISMATCH');
 return {order,offer,customer};
}
/** A paid invoice can be marked paid outside Stripe. Require one actually
 * captured payment allocated entirely to this invoice. Split and manual
 * payments remain outside the automated commercial flow. */
async function paidCharge(stripe:Stripe,invoice:Stripe.Invoice,customer:string){
 const payments=await stripe.invoicePayments.list({invoice:invoice.id,status:'paid',limit:2});
 const p=payments.data[0];
 if(payments.has_more||payments.data.length!==1||!p||!p.livemode||ref(p.invoice)!==invoice.id||
    p.status!=='paid'||p.currency!=='mxn'||p.amount_paid!==invoice.amount_paid||
    p.payment.type!=='payment_intent')throw Error('CUSTOM_PAYMENT_ALLOCATION_REVIEW');
 const id=ref(p.payment.payment_intent);
 if(!id)throw Error('CUSTOM_PAYMENT_INTENT_MISSING');
 const intent=await stripe.paymentIntents.retrieve(id);
 const chargeId=ref(intent.latest_charge);
 if(!chargeId||!intent.livemode||intent.status!=='succeeded'||intent.currency!=='mxn'||
    ref(intent.customer)!==customer||intent.amount_received!==invoice.amount_paid)
  throw Error('CUSTOM_PAYMENT_INTENT_MISMATCH');
 const charge=await stripe.charges.retrieve(chargeId);
 if(!charge.livemode||!charge.paid||!charge.captured||charge.status!=='succeeded'||
    ref(charge.payment_intent)!==id||ref(charge.customer)!==customer||charge.currency!=='mxn'||
    charge.amount_captured!==invoice.amount_paid)
  throw Error('CUSTOM_PAYMENT_CHARGE_MISMATCH');
 return {intent,charge};
}
async function recordFinancialIncident(admin:Admin,offerId:string,invoiceId:string,charge:Stripe.Charge,event:Stripe.Event,kind:string,status:string,amount:number){
 const r=await admin.rpc('custom_offer_record_incident',{p_offer:offerId,p_invoice:invoiceId,p_charge:charge.id,
  p_event:event.id,p_kind:kind,p_status:status,p_amount:amount});
 if(r.error||!['recorded','duplicate'].includes(String(r.data)))throw Error('CUSTOM_FINANCIAL_INCIDENT_UNAVAILABLE');
}
async function handleFinancialEvent(stripe:Stripe,admin:Admin,event:Stripe.Event):Promise<boolean>{
 let charge:Stripe.Charge,kind:string,status:string,amount:number;
 if(event.type==='charge.refunded'){
  charge=await stripe.charges.retrieve((event.data.object as Stripe.Charge).id);
  kind='refund';status=charge.refunded?'full_refund':'partial_refund';amount=charge.amount_refunded;
  if(amount<=0)return false;
 }else if(event.type==='charge.dispute.created'||event.type==='charge.dispute.updated'||event.type==='charge.dispute.closed'){
  const dispute=await stripe.disputes.retrieve((event.data.object as Stripe.Dispute).id);
  const id=ref(dispute.charge);
  if(!id||!dispute.livemode)throw Error('CUSTOM_DISPUTE_UNVERIFIED');
  charge=await stripe.charges.retrieve(id);
  kind='dispute';status=dispute.status;amount=dispute.amount;
 }else return false;
 if(!charge.livemode)return false;
 const intentId=ref(charge.payment_intent);
 if(!intentId)return false;
 const {data:proof,error}=await admin.from('custom_offer_payment_proofs')
  .select('stripe_invoice_id,stripe_payment_intent_id').eq('stripe_charge_id',charge.id).maybeSingle();
 if(error)throw Error('CUSTOM_PROOF_LOOKUP_FAILED');
 if(!proof)return false; // A later paid-invoice handler independently checks the charge.
 if(proof.stripe_payment_intent_id!==intentId)throw Error('CUSTOM_PROOF_COLLISION');
 const invoice=await stripe.invoices.retrieve(proof.stripe_invoice_id);
 const subId=invoiceSubscription(invoice);
 if(!subId)throw Error('CUSTOM_FINANCIAL_SUBSCRIPTION_MISSING');
 const sub=await stripe.subscriptions.retrieve(subId);
 if(sub.metadata.garciloga_billing!==CUSTOM_OFFER_FLOW)throw Error('CUSTOM_FINANCIAL_FLOW_MISMATCH');
 const {order,offer}=await readOrder(admin,sub.metadata.offer_id);
 verifyMetadata(sub.metadata,order,offer);
 if(!invoice.livemode||!sub.livemode||order.stripe_subscription_id!==sub.id||
   order.stripe_customer_id!==ref(charge.customer)||ref(invoice.customer)!==order.stripe_customer_id||
   ref(sub.customer)!==order.stripe_customer_id||charge.currency!=='mxn')
  throw Error('CUSTOM_FINANCIAL_BINDING_MISMATCH');
 await recordFinancialIncident(admin,offer.id,invoice.id,charge,event,kind,status,amount);
 return true;
}
/** Only callable after the existing Stripe signature verification. This block
 * records evidence and invokes atomic fulfillment for the existing tenant.
 * Checkout remains hard-disabled pending the full release checks.
 */
export async function recordCustomOfferPaidEvent(stripe:Stripe,admin:Admin,event:Stripe.Event):Promise<boolean>{
 if(event.type!=='invoice.paid'||!event.livemode)return false;
 const notified=event.data.object as Stripe.Invoice;
 if(!notified.id)return false;
 const invoice=await stripe.invoices.retrieve(notified.id);
 const subId=invoiceSubscription(invoice);
 if(!subId)return false;
 const sub=await stripe.subscriptions.retrieve(subId);
 if(sub.metadata.garciloga_billing!==CUSTOM_OFFER_FLOW)return false;
 const {order,offer,customer}=await verifiedBinding(stripe,admin,sub);
 const receipt=verifyCustomOfferPaidInvoice({offer,
  order:{offerId:order.offer_id,organizationId:order.organization_id,requesterId:order.requester_id,
   interval:order.billing_interval,state:order.state,checkoutSessionId:order.stripe_checkout_id!,
   priceId:order.stripe_price_id!,subscriptionId:sub.id,customerId:customer},
  subscription:sub,invoice,catalogKeys});
 const actual=await paidCharge(stripe,invoice,customer);
 const binding=await admin.rpc('custom_offer_bind_subscription',{p_offer:offer.id,p_org:order.organization_id,
  p_checkout:order.stripe_checkout_id,p_price:order.stripe_price_id,p_subscription:sub.id,p_customer:customer});
 if(binding.error||binding.data!==offer.id)throw Error('CUSTOM_OFFER_BINDING_UNAVAILABLE');
 const saved=await admin.rpc('custom_offer_record_paid',{p_offer:offer.id,p_org:order.organization_id,
  p_invoice:receipt.invoiceId,p_event:event.id,p_event_created:event.created,p_subscription:sub.id,
  p_customer:customer,p_price:order.stripe_price_id,p_quantity:receipt.quantity,p_subtotal:receipt.subtotalCents,
  p_total:receipt.totalCents,p_amount_paid:invoice.amount_paid,p_until:receipt.paidUntil});
 if(saved.error||!['duplicate','recorded_pending_fulfillment'].includes(String(saved.data)))
  throw Error('CUSTOM_OFFER_PAYMENT_EVIDENCE_UNAVAILABLE');
 const proof=await admin.rpc('custom_offer_record_proof',{p_offer:offer.id,p_invoice:invoice.id,p_intent:actual.intent.id,
  p_charge:actual.charge.id,p_amount:invoice.amount_paid});
 if(proof.error||proof.data!=='recorded')throw Error('CUSTOM_PAYMENT_PROOF_UNAVAILABLE');
 const currentCharge=await stripe.charges.retrieve(actual.charge.id);
 let disputeRequiresReview=currentCharge.disputed;
 if(currentCharge.disputed){
  const disputes=await stripe.disputes.list({charge:currentCharge.id,limit:100});
  disputeRequiresReview=disputes.has_more||!disputes.data.length||
   disputes.data.some(d=>d.status!=='won'&&d.status!=='warning_closed');
 }
 if(disputeRequiresReview||currentCharge.amount_refunded>0){
  await recordFinancialIncident(admin,offer.id,invoice.id,currentCharge,event,'payment_review',
   disputeRequiresReview?'disputed':'refunded',disputeRequiresReview?currentCharge.amount:currentCharge.amount_refunded);
  return true;
 }
 const delivered=await admin.rpc('custom_offer_fulfill_paid',{p_offer:offer.id,p_invoice:receipt.invoiceId});
 if(delivered.error||!['fulfilled','duplicate','stale'].includes(String(delivered.data)))
  throw Error('CUSTOM_OFFER_FULFILLMENT_UNAVAILABLE');
 const [contract,delivery,evidence]=await Promise.all([
  admin.from('organization_contracts').select('reference,seat_limit,plan_name,active,valid_until').eq('organization_id',order.organization_id).maybeSingle(),
  admin.from('custom_commercial_offer_deliveries').select('organization_id,stripe_subscription_id,seats,state,paid_until,module_keys').eq('offer_id',offer.id).maybeSingle(),
  admin.from('custom_commercial_offer_receipts').select('fulfillment_status').eq('stripe_invoice_id',receipt.invoiceId).maybeSingle()
 ]);
 const k=contract.data,d=delivery.data;
 if(contract.error||delivery.error||evidence.error||!k||!d||evidence.data?.fulfillment_status!=='fulfilled'||
    k.reference!==sub.id||k.plan_name!=='custom_modular'||k.active!==true||k.seat_limit!==offer.seats||
    !(Date.parse(k.valid_until)>=Date.parse(receipt.paidUntil))||d.organization_id!==order.organization_id||
    d.stripe_subscription_id!==sub.id||d.state!=='active'||d.seats!==offer.seats||
    !(Date.parse(d.paid_until)>=Date.parse(receipt.paidUntil))||!Array.isArray(d.module_keys)||
    d.module_keys.length!==receipt.moduleKeys.length||receipt.moduleKeys.some(key=>!d.module_keys.includes(key)))
  throw Error('CUSTOM_OFFER_FULFILLMENT_READBACK_MISMATCH');
 await prepareCustomOfferPostSale(admin,offer.id);
 return true;
}

/** Route only our dedicated flow. Other Stripe subscriptions must retain
 * their existing handlers. No grant from checkout or subscription status. */
export function customOfferWebhookEnabled(){
 return workspaceProductionEnabled()&&process.env.GARCILOGA_CUSTOM_OFFER_SCHEMA_VERIFIED==='1'&&
  process.env.GARCILOGA_CUSTOM_OFFER_WEBHOOK_VERIFIED==='1'&&
  process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')===true;
}
export async function handleCustomOfferEvent(stripe:Stripe,admin:Admin,event:Stripe.Event):Promise<boolean>{
 if(!event.livemode)return false;
 if(event.type==='invoice.paid')return recordCustomOfferPaidEvent(stripe,admin,event);
 if(event.type==='charge.refunded'||event.type.startsWith('charge.dispute.'))return handleFinancialEvent(stripe,admin,event);
 let sub:Stripe.Subscription;
 let invoice:Stripe.Invoice|undefined;
 if(event.type==='invoice.payment_failed'){
  const notice=event.data.object as Stripe.Invoice;
  invoice=await stripe.invoices.retrieve(notice.id);
  const id=invoiceSubscription(invoice);
  if(!id)return false;
  sub=await stripe.subscriptions.retrieve(id);
 }else if(event.type==='customer.subscription.deleted'||event.type==='customer.subscription.created'||event.type==='customer.subscription.updated'){
  const notice=event.data.object as Stripe.Subscription;
  if(notice.metadata?.garciloga_billing!==CUSTOM_OFFER_FLOW)return false;
  sub=await stripe.subscriptions.retrieve(notice.id);
 }else if(event.type==='checkout.session.completed'||event.type==='checkout.session.async_payment_succeeded'||event.type==='checkout.session.async_payment_failed'||event.type==='checkout.session.expired'){
  const notice=event.data.object as Stripe.Checkout.Session;
  if(notice.metadata?.garciloga_billing!==CUSTOM_OFFER_FLOW)return false;
  const {order,offer}=await readOrder(admin,notice.metadata.offer_id);
  const checkout=await stripe.checkout.sessions.retrieve(notice.id);
  verifyMetadata(checkout.metadata,order,offer);
  if(!checkout.livemode||checkout.id!==order.stripe_checkout_id||checkout.client_reference_id!==offer.id)
   throw Error('CUSTOM_OFFER_CHECKOUT_UNVERIFIED');
  if(event.type==='checkout.session.expired'){
   // Retrieve current terminal state; never allow recovery from a local timer
   // or a session whose payment/subscription outcome may still be pending.
   if(checkout.status!=='expired'||checkout.payment_status!=='unpaid'||checkout.subscription!==null)
    throw Error('CUSTOM_RECOVERY_PAYMENT_REVIEW');
   const expired=await admin.rpc('custom_offer_mark_expired',{p_offer:offer.id,p_checkout:checkout.id,p_event:event.id});
   if(expired.error||!['expired','duplicate'].includes(String(expired.data)))
    throw Error('CUSTOM_RECOVERY_UNAVAILABLE');
  }
  const observation=checkout.status==='expired'?'expired':checkout.payment_status==='paid'?'paid_awaiting_invoice':
   event.type==='checkout.session.async_payment_failed'?'failed':'pending';
  const observed=await admin.rpc('custom_offer_observe_checkout',{p_offer:offer.id,p_checkout:checkout.id,p_state:observation});
  if(observed.error||!['observed','terminal','stale'].includes(String(observed.data)))throw Error('CUSTOM_CHECKOUT_OBSERVATION_UNAVAILABLE');
  // Invoice.paid plus verified captured charge alone authorizes fulfillment.
  return true;
 }else return false;
 if(sub.metadata?.garciloga_billing!==CUSTOM_OFFER_FLOW)return false;
 if(!sub.livemode)throw Error('CUSTOM_OFFER_EVENT_MODE_INVALID');
 if(event.type==='customer.subscription.created'||event.type==='customer.subscription.updated')return true;
 const {order,offer}=await readOrder(admin,sub.metadata.offer_id);
 verifyMetadata(sub.metadata,order,offer);
 // Initial failed payment has not granted anything; do not bind a customer
 // from metadata alone. The eventual paid invoice binds the verified checkout.
 if(!order.stripe_subscription_id&&!order.stripe_customer_id)return true;
 const customer=ref(sub.customer);
 if(!customer||sub.id!==order.stripe_subscription_id||customer!==order.stripe_customer_id)
  throw Error('CUSTOM_OFFER_SUBSCRIPTION_MISMATCH');
 if(invoice){
  if(!invoice.livemode||ref(invoice.customer)!==customer||invoiceSubscription(invoice)!==sub.id)
   throw Error('CUSTOM_OFFER_INVOICE_MISMATCH');
  if(invoice.status==='paid'||ref(sub.latest_invoice)!==invoice.id)return true;
 }else if(sub.status!=='canceled')throw Error('CUSTOM_OFFER_CANCELLATION_UNVERIFIED');
 const applied=await admin.rpc('custom_offer_apply_lifecycle',{p_offer:offer.id,p_subscription:sub.id,
  p_customer:customer,p_event:event.id,p_created:event.created,
  p_kind:event.type==='invoice.payment_failed'?'payment_failed':'subscription_deleted'});
 if(applied.error||!['duplicate','stale','past_due','canceled'].includes(String(applied.data)))
  throw Error('CUSTOM_OFFER_LIFECYCLE_UNAVAILABLE');
 return true;
}
