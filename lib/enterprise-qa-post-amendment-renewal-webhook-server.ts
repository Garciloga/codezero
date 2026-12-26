import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {enterpriseQaSeatOwnerDecisionsEnabled} from './enterprise-qa-seat-request-server';
import {readEnterpriseTestIntent} from './enterprise-test-checkout-intent-server';
import {enterpriseInvoiceSubscriptionSnapshot} from './enterprise-qa-seat-invoice-metadata.ts';
import {reviewQaPostAmendmentRenewalPaidEvidence} from './enterprise-qa-post-amendment-renewal-invoice-policy.ts';
import {verifyQaStripeInvoiceCollected} from './enterprise-qa-stripe-invoice-collection-policy.ts';

/**
 * Dedicated TEST-only, signature-verified annual cycle after a paid increase.
 * Separate from original Checkout annual receipt and amendment webhook.
 * No Stripe writes, entitlements, LIVE, or legacy contract mutations.
 */
export function enterpriseQaPostAmendmentRenewalWebhookEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseQaSeatOwnerDecisionsEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_POST_AMENDMENT_RENEWAL_SCHEMA_VERIFIED==='1'&&
  env.GARCILOGA_ENTERPRISE_QA_POST_AMENDMENT_RENEWAL_WEBHOOKS==='1'&&
  typeof env.STRIPE_TEST_SECRET_KEY==='string'&&
  env.STRIPE_TEST_SECRET_KEY.startsWith('sk_test_')&&
  typeof env.STRIPE_TEST_POST_AMENDMENT_RENEWAL_WEBHOOK_SECRET==='string'&&
  env.STRIPE_TEST_POST_AMENDMENT_RENEWAL_WEBHOOK_SECRET.startsWith('whsec_');
}
const stripeRef=(x:{id:string}|string|null|undefined)=>
 typeof x==='string'?x:x?.id??null;
type SavedRow={
 stripe_event_id:string;stripe_invoice_id:string;amendment_request_id:string;
 amendment_invoice_id:string;organization_id:string;quote_id:string;
 quote_revision:number;stripe_subscription_id:string;
 original_annual_invoice_id:string;stripe_price_id:string;seat_count:number;
 annual_unit_cents:number|string;period_start:string;paid_through:string;
 invoice_paid_at:string;event_created_at:string;
 subtotal_cents:number|string;tax_cents:number|string;total_cents:number|string;
 amount_paid_cents:number|string;currency:string;stripe_livemode:boolean;
 evidence_kind:string;
};
const columns='stripe_event_id,stripe_invoice_id,amendment_request_id,amendment_invoice_id,organization_id,quote_id,quote_revision,stripe_subscription_id,original_annual_invoice_id,stripe_price_id,seat_count,annual_unit_cents,period_start,paid_through,invoice_paid_at,event_created_at,subtotal_cents,tax_cents,total_cents,amount_paid_cents,currency,stripe_livemode,evidence_kind';
function isSame(a:SavedRow,b:SavedRow):boolean{
 const keys:(keyof SavedRow)[]=[
  'stripe_event_id','stripe_invoice_id','amendment_request_id',
  'amendment_invoice_id','organization_id','quote_id','quote_revision',
  'stripe_subscription_id','original_annual_invoice_id','stripe_price_id',
  'seat_count','currency','stripe_livemode','evidence_kind'
 ];
 const numeric:(keyof SavedRow)[]=[
  'annual_unit_cents','subtotal_cents','tax_cents','total_cents','amount_paid_cents'
 ];
 const dateKeys:(keyof SavedRow)[]=[
  'period_start','paid_through','invoice_paid_at','event_created_at'
 ];
 return keys.every(k=>a[k]===b[k])&&
  dateKeys.every(k=>Number.isFinite(Date.parse(String(a[k])))&&
   Date.parse(String(a[k]))===Date.parse(String(b[k])))&&
  numeric.every(k=>Number(a[k])===Number(b[k]));
}
export type PostAmendmentRenewalWebhookResult={
 received:true;ignored?:true;duplicate?:true;
 recorded?:'renewal_after_amendment_paid_test';
 createsCharge:false;updatesSubscription:false;
 grantsEntitlements:false;changesLegacyContracts:false;
};
const inert=():PostAmendmentRenewalWebhookResult=>({
 received:true,ignored:true,createsCharge:false,
 updatesSubscription:false,grantsEntitlements:false,
 changesLegacyContracts:false
});
export async function handleVerifiedQaPostAmendmentRenewalEvent(
 stripe:Stripe,event:Stripe.Event
):Promise<PostAmendmentRenewalWebhookResult>{
 if(!enterpriseQaPostAmendmentRenewalWebhookEnabled())
  throw Error('QA_POST_RENEWAL_WEBHOOK_DISABLED');
 if(event.livemode)throw Error('QA_POST_RENEWAL_LIVE_EVENT_FORBIDDEN');
 if(event.type!=='invoice.paid')return inert();
 const notified=event.data.object as Stripe.Invoice;
 if(notified.billing_reason!=='subscription_cycle')return inert();
 if(!/^evt_[A-Za-z0-9]+$/.test(event.id)||
    !Number.isSafeInteger(event.created)||event.created<=0||
    !/^in_[A-Za-z0-9]+$/.test(notified.id))
  throw Error('QA_POST_RENEWAL_SIGNED_EVENT_INVALID');
 const subscriptionId=stripeRef(notified.parent?.subscription_details?.subscription);
 if(!subscriptionId||!/^sub_[A-Za-z0-9]+$/.test(subscriptionId))
  throw Error('QA_POST_RENEWAL_SUBSCRIPTION_MISSING');
 const admin=createAdminSupabase();
 // Only subscriptions with an immutable, signature-verified paid increase
 // are considered. All other annual cycles stay on the original webhook.
 const {data:amendment,error:amendmentError}=await admin
  .from('enterprise_modular_qa_seat_amendment_invoices')
  .select('request_id,stripe_invoice_id,annual_invoice_id,organization_id,quote_id,quote_revision,stripe_subscription_id,original_seats,requested_seats,invoice_paid_at,paid_through,stripe_livemode,evidence_kind')
  .eq('stripe_subscription_id',subscriptionId).maybeSingle();
 if(amendmentError)throw Error('QA_POST_RENEWAL_AMENDMENT_READ_FAILED');
 if(!amendment)return inert();
 if(amendment.stripe_subscription_id!==subscriptionId||
    amendment.stripe_livemode!==false||
    amendment.evidence_kind!=='seat_increase_paid_test')
  throw Error('QA_POST_RENEWAL_AMENDMENT_SCOPE_INVALID');
 // Exact signed event duplicate? Confirm the entire immutable payload,
 // and only then acknowledge as duplicate. Never create another renewal.
 const existing=await admin.from('enterprise_modular_qa_post_amendment_renewals')
  .select(columns).eq('stripe_invoice_id',notified.id).maybeSingle();
 if(existing.error)throw Error('QA_POST_RENEWAL_LEDGER_READ_FAILED');
 if(existing.data){
  if(existing.data.stripe_event_id!==event.id||
     existing.data.stripe_invoice_id!==notified.id||
     existing.data.organization_id!==amendment.organization_id||
     existing.data.quote_id!==amendment.quote_id||
     existing.data.quote_revision!==amendment.quote_revision||
     existing.data.stripe_subscription_id!==subscriptionId||
     existing.data.amendment_request_id!==amendment.request_id||
     existing.data.amendment_invoice_id!==amendment.stripe_invoice_id||
     existing.data.original_annual_invoice_id!==amendment.annual_invoice_id||
     existing.data.seat_count!==amendment.requested_seats||
     existing.data.stripe_livemode!==false||
     existing.data.evidence_kind!=='renewal_after_amendment_paid_test'||
     Date.parse(existing.data.event_created_at)!==event.created*1000)
   throw Error('QA_POST_RENEWAL_DUPLICATE_CONFLICT');
  // An old retry is safe after a later renewal: the signed event already
  // has a strictly matching, immutable receipt in QA. Do NOT require the
  // old invoice to remain provider.latest_invoice forever.
  return {received:true,duplicate:true,createsCharge:false,
   updatesSubscription:false,grantsEntitlements:false,changesLegacyContracts:false};
 }

 const [{data:req,error:reqError},{data:term,error:termError}]=await Promise.all([
  admin.from('enterprise_modular_qa_seat_change_requests')
   .select('request_id,organization_id,quote_id,quote_revision,stripe_checkout_session_id,stripe_subscription_id,stripe_price_id,old_seats,requested_seats,direction,current_paid_through,stripe_livemode')
   .eq('request_id',amendment.request_id)
   .eq('organization_id',amendment.organization_id)
   .eq('quote_id',amendment.quote_id).maybeSingle(),
  admin.from('enterprise_modular_test_paid_terms')
   .select('stripe_invoice_id,organization_id,quote_id,quote_revision,stripe_subscription_id,checkout_session_id,stripe_price_id,seat_count,paid_through,stripe_livemode,evidence_kind')
   .eq('stripe_invoice_id',amendment.annual_invoice_id)
   .eq('organization_id',amendment.organization_id)
   .eq('quote_id',amendment.quote_id).maybeSingle()
 ]);
 if(reqError||termError||!req||!term||
    req.request_id!==amendment.request_id||req.direction!=='increase'||
    req.stripe_livemode!==false||term.stripe_livemode!==false||
    !['paid_test','renewal_paid_test'].includes(term.evidence_kind)||
    req.quote_revision!==amendment.quote_revision||
    req.stripe_subscription_id!==subscriptionId||
    req.old_seats!==amendment.original_seats||
    req.requested_seats!==amendment.requested_seats||
    term.quote_revision!==req.quote_revision||
    term.stripe_subscription_id!==subscriptionId||
    term.stripe_price_id!==req.stripe_price_id||
    term.checkout_session_id!==req.stripe_checkout_session_id||
    term.seat_count!==req.old_seats||
    !Number.isFinite(Date.parse(term.paid_through))||
    Date.parse(term.paid_through)<Date.parse(req.current_paid_through)||
    Date.parse(amendment.paid_through)!==Date.parse(req.current_paid_through))
  throw Error('QA_POST_RENEWAL_PAID_ORIGINAL_TERM_MISMATCH');

 const provider=await stripe.subscriptions.retrieve(subscriptionId);
 const intent=await readEnterpriseTestIntent(provider.metadata?.test_request_key??'');
 if(!intent||intent.organizationId!==req.organization_id||
    intent.quoteId!==req.quote_id||
    intent.quoteRevision!==req.quote_revision||
    intent.checkoutSessionId!==req.stripe_checkout_session_id||
    intent.seatCount!==req.old_seats||intent.priceId!==req.stripe_price_id)
  throw Error('QA_POST_RENEWAL_INITIAL_INTENT_UNVERIFIED');
 const [invoice,session]=await Promise.all([
  stripe.invoices.retrieve(notified.id,{expand:['payments']}),
  stripe.checkout.sessions.retrieve(req.stripe_checkout_session_id)
 ]);
 const item=provider.items.data[0];
 if(invoice.id!==notified.id||invoice.livemode!==false||
    invoice.billing_reason!=='subscription_cycle'||
    stripeRef(invoice.parent?.subscription_details?.subscription)!==subscriptionId||
    stripeRef(invoice.customer)!==stripeRef(provider.customer)||
    provider.id!==subscriptionId||provider.livemode!==false||
    provider.status!=='active'||provider.cancel_at_period_end||
    provider.pending_update!==null||
    provider.collection_method!=='charge_automatically'||
    provider.metadata?.type!=='enterprise_modular_test'||
    provider.metadata?.seat_change_type!=='enterprise_modular_test_seat_amendment'||
    provider.metadata?.seat_change_request_id!==amendment.request_id||
    provider.metadata?.organization_id!==req.organization_id||
    provider.metadata?.quote_id!==req.quote_id||
    provider.metadata?.quote_revision!==String(req.quote_revision)||
    provider.metadata?.test_request_key!==intent.requestKey||
    provider.items.data.length!==1||!item||
    item.price.id!==req.stripe_price_id||
    item.price.currency!=='mxn'||
    item.price.recurring?.interval!=='year'||
    item.price.billing_scheme!=='per_unit'||
    item.quantity!==req.requested_seats||
    stripeRef(provider.latest_invoice)!==invoice.id||
    session.livemode!==false||session.status!=='complete'||
    session.mode!=='subscription'||stripeRef(session.subscription)!==subscriptionId||
    stripeRef(session.customer)!==stripeRef(provider.customer)||
    session.metadata?.type!=='enterprise_modular_test'||
    session.metadata?.test_request_key!==intent.requestKey||
    session.metadata?.organization_id!==req.organization_id||
    session.metadata?.quote_id!==req.quote_id||
    session.metadata?.quote_revision!==String(req.quote_revision))
  throw Error('QA_POST_RENEWAL_STRIPE_SCOPE_MISMATCH');
 // The invoice snapshot is immutable at generation, unlike the CURRENT
 // subscription metadata. Reject stale/cross-tenant invoice snapshots.
 const snapshot=enterpriseInvoiceSubscriptionSnapshot(invoice);
 if(snapshot?.type!=='enterprise_modular_test'||
    snapshot.organization_id!==req.organization_id||
    snapshot.quote_id!==req.quote_id||
    snapshot.quote_revision!==String(req.quote_revision)||
    snapshot.test_request_key!==intent.requestKey||
    snapshot.seat_change_type!=='enterprise_modular_test_seat_amendment'||
    snapshot.seat_change_request_id!==amendment.request_id)
  throw Error('QA_POST_RENEWAL_INVOICE_SNAPSHOT_MISMATCH');

 const line=invoice.lines.data[0];
 const linePrice=line as Stripe.InvoiceLineItem&{
  price?:{id:string}|null;
  pricing?:{price_details?:{price:string|null}|null}|null
 };
 const priceId=linePrice?.pricing?.price_details?.price??
  linePrice?.price?.id??null;
 // Stripe's current InvoiceLineItem type no longer exposes the former
 // top-level proration boolean. Require subscription_cycle, exactly one
 // yearly priced line, matching quantity, amount and period instead.
 if(invoice.lines.has_more||invoice.lines.data.length!==1||!line||
    line.quantity!==req.requested_seats||
    line.amount!==invoice.subtotal||
    priceId!==req.stripe_price_id||
    !Number.isSafeInteger(line.period?.start)||
    !Number.isSafeInteger(line.period?.end)||
    !Number.isSafeInteger(item.price.unit_amount)||
    !item.price.unit_amount||item.price.unit_amount<=0)
  throw Error('QA_POST_RENEWAL_ANNUAL_INVOICE_LINE_INVALID');

 const raw=invoice as Stripe.Invoice&{
  paid_out_of_band?:boolean;
  automatic_tax?:{status?:string|null};
  total_discount_amounts?:{amount:number}[];
 };
 // invoice.paid is also emitted for out-of-band payments in modern
 // Stripe APIs. Require one actual TEST PaymentIntent and a complete,
 // non-truncated invoice payment allocation for this dedicated QA writer.
 const verifiedInvoice=invoice as Stripe.Invoice&{
  amount_paid_off_stripe?:number|null;
  payments?:{
   has_more:boolean;
   data:Array<{
    invoice:string|{id:string};amount_paid:number;status:string;
    currency:string;livemode:boolean;
    payment:{type:string;payment_intent:string|{id:string}|null}
   }>
  }
 };
 const allocations=verifiedInvoice.payments?.data??[];
 const piId=allocations.length===1?
  stripeRef(allocations[0].payment?.payment_intent):null;
 const paymentIntent=piId&&/^pi_[A-Za-z0-9]+$/.test(piId)?
  await stripe.paymentIntents.retrieve(piId):null;
 verifyQaStripeInvoiceCollected({
  invoiceId:invoice.id,invoiceCurrency:invoice.currency,
  amountPaidCents:invoice.amount_paid,
  offStripeAmountCents:verifiedInvoice.amount_paid_off_stripe??null,
  paymentsHaveMore:verifiedInvoice.payments?.has_more??true,
  payments:allocations.map(p=>({
   invoiceId:stripeRef(p.invoice)??'',paymentIntentId:stripeRef(p.payment?.payment_intent),
   paymentType:p.payment?.type??'',status:p.status,
   // Stripe may return null for a payment allocation; fail closed
   // instead of treating absence as a collected amount.
   amountPaidCents:p.amount_paid??-1,currency:p.currency,livemode:p.livemode
  })),
  intent:paymentIntent?{
   id:paymentIntent.id,status:paymentIntent.status,livemode:paymentIntent.livemode,
   currency:paymentIntent.currency,amountReceivedCents:paymentIntent.amount_received
  }:null
 });
 const tax=invoice.total-invoice.subtotal;
 reviewQaPostAmendmentRenewalPaidEvidence({
  evidence:{
   organizationId:req.organization_id,quoteId:req.quote_id,
   quoteRevision:req.quote_revision,
   amendmentRequestId:req.request_id,subscriptionId,
   priceId:req.stripe_price_id,
   originalAnnualInvoiceId:term.stripe_invoice_id,
   amendmentInvoiceId:amendment.stripe_invoice_id,
   renewalInvoiceId:invoice.id,stripeEventId:event.id,
   originalPaidThroughEpochSec:Math.round(Date.parse(term.paid_through)/1000),
   amendmentPaidAtEpochSec:Math.round(Date.parse(amendment.invoice_paid_at)/1000),
   periodStartEpochSec:line.period.start,periodEndEpochSec:line.period.end,
   invoicePaidAtEpochSec:invoice.status_transitions?.paid_at??0,
   eventCreatedEpochSec:event.created,
   seatCount:req.requested_seats,unitAmountCents:item.price.unit_amount,
   subtotalCents:invoice.subtotal,taxCents:tax,totalCents:invoice.total,
   amountPaidCents:invoice.amount_paid,amountRemainingCents:invoice.amount_remaining,
   invoiceReason:invoice.billing_reason,invoiceStatus:invoice.status??'',
   currency:invoice.currency,livemode:invoice.livemode,
   collectionMethod:invoice.collection_method,
   paidOutOfBand:raw.paid_out_of_band===true,
   automaticTaxStatus:raw.automatic_tax?.status??null,
   hasDiscounts:(raw.total_discount_amounts??[]).some(x=>x.amount>0),
   signedWebhookVerified:true,providerInvoiceVerified:true,
   providerSubscriptionVerified:true,tenantLedgerVerified:true
  },
  nowEpochSec:Math.floor(Date.now()/1000)
 });
 if(!Number.isSafeInteger(item.current_period_end)||
    item.current_period_end<line.period.end)
  throw Error('QA_POST_RENEWAL_PROVIDER_PERIOD_CHANGED');
 const row={
  stripe_event_id:event.id,stripe_invoice_id:invoice.id,
  amendment_request_id:req.request_id,
  amendment_invoice_id:amendment.stripe_invoice_id,
  organization_id:req.organization_id,quote_id:req.quote_id,
  quote_revision:req.quote_revision,stripe_subscription_id:subscriptionId,
  original_annual_invoice_id:term.stripe_invoice_id,
  stripe_price_id:req.stripe_price_id,seat_count:req.requested_seats,
  annual_unit_cents:item.price.unit_amount,
  period_start:new Date(line.period.start*1000).toISOString(),
  paid_through:new Date(line.period.end*1000).toISOString(),
  invoice_paid_at:new Date((invoice.status_transitions?.paid_at??0)*1000).toISOString(),
  event_created_at:new Date(event.created*1000).toISOString(),
  subtotal_cents:invoice.subtotal,tax_cents:tax,total_cents:invoice.total,
  amount_paid_cents:invoice.amount_paid,currency:'mxn',
  stripe_livemode:false,evidence_kind:'renewal_after_amendment_paid_test'
 };
 const {error}=await admin.from('enterprise_modular_qa_post_amendment_renewals')
  .insert(row);
 if(error){
  if(error.code!=='23505')throw Error('QA_POST_RENEWAL_LEDGER_UNAVAILABLE');
  const previous=await admin.from('enterprise_modular_qa_post_amendment_renewals')
   .select(columns).eq('stripe_invoice_id',invoice.id).maybeSingle();
  if(previous.error||!previous.data||!isSame(previous.data as SavedRow,row as SavedRow))
   throw Error('QA_POST_RENEWAL_DUPLICATE_CONFLICT');
  return {received:true,duplicate:true,createsCharge:false,
   updatesSubscription:false,grantsEntitlements:false,changesLegacyContracts:false};
 }
 return {received:true,recorded:'renewal_after_amendment_paid_test',
  createsCharge:false,updatesSubscription:false,
  grantsEntitlements:false,changesLegacyContracts:false};
}
