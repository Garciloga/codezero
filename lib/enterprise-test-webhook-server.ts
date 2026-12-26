import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {enterpriseStripeTestCheckoutEnabled} from './enterprise-stripe-test-checkout-server';
import {readEnterpriseTestIntent,type EnterpriseTestIntent} from './enterprise-test-checkout-intent-server';
import {quoteEnterpriseProposal,type EnterpriseQuoteRequest} from './enterprise-modular-pricing-proposal.ts';
import {verifyAnnualTestInvoice} from './enterprise-modular-tax-policy.ts';
import {classifyEnterpriseTestLifecycle} from './enterprise-modular-test-lifecycle.ts';
import {enterpriseTestPaidTermsEnabled,saveEnterpriseTestPaidTerm} from './enterprise-test-paid-term-server';
import {isQaSeatAmendmentInvoice} from './enterprise-qa-seat-invoice-metadata.ts';
import {enterpriseQaPostAmendmentRenewalWebhookEnabled} from './enterprise-qa-post-amendment-renewal-webhook-server';

export function enterpriseTestWebhookEnabled(env:Record<string,string|undefined>=process.env):boolean{
 return enterpriseStripeTestCheckoutEnabled(env) &&
  env.GARCILOGA_ENTERPRISE_STRIPE_TEST_WEBHOOKS==='1' &&
  typeof env.STRIPE_TEST_WEBHOOK_SECRET==='string' &&
  env.STRIPE_TEST_WEBHOOK_SECRET.startsWith('whsec_');
}
const eventKinds=new Set<string>([
 'checkout.session.completed','checkout.session.async_payment_succeeded',
 'invoice.paid','invoice.payment_failed',
 'customer.subscription.updated','customer.subscription.deleted'
]);
export type TestWebhookResult={received:true;ignored?:true;duplicate?:true;recorded?:'checkout_observed'|'paid_test'|'renewal_paid_test'|'payment_failed_test'|'cancellation_scheduled_test'|'cancellation_reversed_test'|'canceled_test';grantsEntitlements:false};
const ignored=():TestWebhookResult=>({received:true,ignored:true,grantsEntitlements:false});
const ref=(item:{id:string}|string|null|undefined)=>
 typeof item==='string'?item:item?.id??null;
const date=(seconds:number)=>new Date(seconds*1000).toISOString();

function requireMetadata(metadata:Stripe.Metadata|null|undefined,intent:EnterpriseTestIntent):void{
 if(!metadata||metadata.type!=='enterprise_modular_test'||
    metadata.test_request_key!==intent.requestKey||
    metadata.organization_id!==intent.organizationId||
    metadata.quote_id!==intent.quoteId||
    metadata.quote_revision!==String(intent.quoteRevision)||
    metadata.annual_total_cents!==String(intent.expectedAnnualCents))
   throw Error('TEST_EVENT_METADATA_MISMATCH');
}
async function requireApprovedSnapshot(intent:EnterpriseTestIntent){
 const admin=createAdminSupabase();
 const {data,error}=await admin.from('enterprise_modular_quote_revisions')
  .select('state,event_kind,request_snapshot,quote_snapshot')
  .eq('organization_id',intent.organizationId).eq('quote_id',intent.quoteId)
  .eq('revision',intent.quoteRevision).maybeSingle();
 if(error||!data||data.state!=='owner_approved'||data.event_kind!=='approve')
   throw Error('TEST_EVENT_APPROVAL_NOT_VERIFIED');
 let expected:ReturnType<typeof quoteEnterpriseProposal>;
 try{expected=quoteEnterpriseProposal(data.request_snapshot as EnterpriseQuoteRequest);}
 catch{throw Error('TEST_EVENT_QUOTE_INVALID');}
 const stored=data.quote_snapshot as typeof expected;
 if(stored.proposalVersion!==expected.proposalVersion||
    stored.status!==expected.status||
    stored.currency!=='MXN'||stored.billingInterval!=='year'||
    stored.excludesTax!==true||
    stored.base!==expected.base||stored.bundle!==expected.bundle||
    stored.monthlyPerSeatCents!==expected.monthlyPerSeatCents||
    stored.monthlyEquivalentCents!==expected.monthlyEquivalentCents||
    stored.annualPrepayCents!==expected.annualPrepayCents||
    stored.seats!==expected.seats||
    !Array.isArray(stored.moduleKeys)||
    stored.moduleKeys.length!==expected.moduleKeys.length||
    !expected.moduleKeys.every(k=>stored.moduleKeys.includes(k))||
    expected.seats!==intent.seatCount||
    expected.annualPrepayCents!==intent.expectedAnnualCents||
    stored.grantsEntitlements!==false||stored.requiresOwnerApproval!==true)
   throw Error('TEST_EVENT_QUOTE_AMOUNT_CHANGED');
}

type TestReceipt={
 stripe_event_id:string;stripe_event_type:string;evidence_kind:'checkout_observed'|'paid_test'|'renewal_paid_test'|'payment_failed_test'|'cancellation_scheduled_test'|'cancellation_reversed_test'|'canceled_test';
 organization_id:string;quote_id:string;quote_revision:number;
 checkout_session_id:string;stripe_price_id:string;seat_count:number;
 expected_total_cents:number;stripe_subscription_id:string;stripe_invoice_id:string|null;
 currency:'mxn';stripe_livemode:false;stripe_event_created:string;
};
const receiptFields='stripe_event_id,stripe_event_type,evidence_kind,organization_id,quote_id,quote_revision,checkout_session_id,stripe_price_id,seat_count,expected_total_cents,stripe_subscription_id,stripe_invoice_id,currency,stripe_livemode';
function sameReceipt(left:TestReceipt,right:TestReceipt){
 return left.stripe_event_type===right.stripe_event_type&&left.evidence_kind===right.evidence_kind&&
  left.organization_id===right.organization_id&&left.quote_id===right.quote_id&&
  left.quote_revision===right.quote_revision&&left.checkout_session_id===right.checkout_session_id&&
  left.stripe_price_id===right.stripe_price_id&&left.seat_count===right.seat_count&&
  left.expected_total_cents===right.expected_total_cents&&
  left.stripe_subscription_id===right.stripe_subscription_id&&
  left.stripe_invoice_id===right.stripe_invoice_id&&left.currency===right.currency&&
  left.stripe_livemode===false;
}

async function saveSignedReceipt(receipt:TestReceipt):Promise<TestWebhookResult>{
 const admin=createAdminSupabase();
 const {error}=await admin.from('enterprise_modular_test_payment_receipts').insert(receipt);
 if(error&&error.code!=='23505')throw Error('TEST_RECEIPT_STORAGE_UNAVAILABLE');
 if(error){
  // Stripe retries the same event ID, or might deliver a duplicate event for
  // an already recorded invoice. Only acknowledge matching signed evidence.
  let query=admin.from('enterprise_modular_test_payment_receipts').select(receiptFields);
  // A paid invoice is unique. Failed attempts may occur more than once
  // for the same invoice; those are distinct Stripe events, not duplicates.
  if(receipt.stripe_invoice_id&&['paid_test','renewal_paid_test'].includes(receipt.evidence_kind))
   query=query.eq('stripe_invoice_id',receipt.stripe_invoice_id)
    .in('evidence_kind',['paid_test','renewal_paid_test']);
  else query=query.eq('stripe_event_id',receipt.stripe_event_id);
  const {data:existing,error:readError}=await query.maybeSingle();
  if(readError||!existing||!sameReceipt(existing as TestReceipt,receipt))
   throw Error('TEST_RECEIPT_DUPLICATE_MISMATCH');
  return {received:true,duplicate:true,grantsEntitlements:false};
 }
 return {received:true,recorded:receipt.evidence_kind,grantsEntitlements:false};
}

/**
 * Calls Stripe API to verify the event object. Never trusts URL redirects,
 * unverified webhook bodies, or metadata without a bound local Checkout
 * intent. This is strictly an EVIDENCE ledger, never entitlement activation.
 */
export async function handleVerifiedEnterpriseTestEvent(
 stripe:Stripe,event:Stripe.Event
):Promise<TestWebhookResult>{
 if(event.livemode)throw Error('LIVE_EVENT_FORBIDDEN');
 if(!eventKinds.has(event.type))return ignored();
 // A separately registered, signed TEST seat-amendment invoice does NOT
 // match the initial annual seat quantity. Leave it to the independent
 // QA amendment evidence webhook; do not retry a false annual mismatch.
 if((event.type==='invoice.paid'||event.type==='invoice.payment_failed')&&(
    (event.data.object as Stripe.Invoice).billing_reason==='subscription_update'||
    isQaSeatAmendmentInvoice(event.data.object as Stripe.Invoice)))
   return ignored();
 let subscriptionId:string|null=null;
 let invoice:Stripe.Invoice|null=null;
 let emittedSessionId:string|null=null;
 let emittedSubscription:Stripe.Subscription|null=null;
 let metadata:Stripe.Metadata|undefined;
 if(event.type==='checkout.session.completed'||event.type==='checkout.session.async_payment_succeeded'){
  const notified=event.data.object as Stripe.Checkout.Session;
  if(notified.metadata?.type!=='enterprise_modular_test')return ignored();
  emittedSessionId=notified.id;
  metadata=notified.metadata??undefined;
  subscriptionId=ref(notified.subscription);
 }else if(event.type==='customer.subscription.updated'||event.type==='customer.subscription.deleted'){
  const notified=event.data.object as Stripe.Subscription;
  if(notified.metadata?.type!=='enterprise_modular_test')return ignored();
  if(event.type==='customer.subscription.updated'){
   const previous=(event.data as {previous_attributes?:Record<string,unknown>}).previous_attributes;
   if(!previous||!Object.prototype.hasOwnProperty.call(previous,'cancel_at_period_end'))
    return ignored();
  }
  emittedSubscription=notified;subscriptionId=notified.id;
  metadata=notified.metadata;
 }else{
  const notified=event.data.object as Stripe.Invoice;
  invoice=await stripe.invoices.retrieve(notified.id);
  if(invoice.livemode)throw Error('LIVE_INVOICE_FORBIDDEN');
  subscriptionId=ref(invoice.parent?.subscription_details?.subscription);
  if(!subscriptionId)return ignored();
 }
 if(!subscriptionId||!/^sub_[A-Za-z0-9]+$/.test(subscriptionId))
  throw Error('TEST_EVENT_SUBSCRIPTION_MISSING');
 const subscription=await stripe.subscriptions.retrieve(subscriptionId);
 if(subscription.livemode||subscription.id!==subscriptionId)
  throw Error('LIVE_SUBSCRIPTION_FORBIDDEN');
 if(emittedSubscription&&
   (subscription.status!==emittedSubscription.status||
    subscription.cancel_at_period_end!==emittedSubscription.cancel_at_period_end))
   throw Error('TEST_SUBSCRIPTION_EVENT_STALE');
 if(subscription.metadata?.type!=='enterprise_modular_test')return ignored();
 const requestKey=subscription.metadata?.test_request_key;
 if(!isUuid(requestKey))throw Error('TEST_EVENT_REQUEST_KEY_MISSING');
 const intent=await readEnterpriseTestIntent(requestKey);
 if(!intent||!intent.checkoutSessionId)throw Error('TEST_EVENT_INTENT_NOT_BOUND');
 if(emittedSessionId&&emittedSessionId!==intent.checkoutSessionId)
  throw Error('TEST_EVENT_SESSION_CHANGED');
 requireMetadata(subscription.metadata,intent);
 if(metadata)requireMetadata(metadata,intent);
 const session=await stripe.checkout.sessions.retrieve(intent.checkoutSessionId);
 if(session.livemode||session.id!==intent.checkoutSessionId||
    session.mode!=='subscription'||session.status!=='complete'||
    ref(session.subscription)!==subscriptionId||session.currency!=='mxn'||
    session.amount_subtotal!==intent.expectedAnnualCents)
  throw Error('TEST_EVENT_SESSION_UNVERIFIED');
 requireMetadata(session.metadata,intent);
 // A paid TEST upgrade changes the provider quantity while the immutable
 // Checkout intent still describes the ORIGINAL seats. Only after a
 // verified signed seat-increase receipt and a separately ENABLED renewal
 // writer may the initial ledger ignore a subsequent subscription_cycle.
 if(invoice?.billing_reason==='subscription_cycle'&&
    subscription.items.data[0]?.quantity!==intent.seatCount){
  if(!enterpriseQaPostAmendmentRenewalWebhookEnabled())
   throw Error('QA_POST_RENEWAL_WRITER_NOT_ENABLED');
  const {data:amendment,error:amendmentError}=await createAdminSupabase()
   .from('enterprise_modular_qa_seat_amendment_invoices')
   .select('request_id,organization_id,quote_id,quote_revision,stripe_subscription_id,annual_invoice_id,original_seats,requested_seats,stripe_livemode,evidence_kind')
   .eq('stripe_subscription_id',subscriptionId)
   .eq('organization_id',intent.organizationId)
   .eq('quote_id',intent.quoteId).maybeSingle();
  if(amendmentError||!amendment||
     amendment.quote_revision!==intent.quoteRevision||
     amendment.original_seats!==intent.seatCount||
     amendment.requested_seats!==subscription.items.data[0]?.quantity||
     amendment.stripe_livemode!==false||
     amendment.evidence_kind!=='seat_increase_paid_test'||
     subscription.metadata?.seat_change_request_id!==amendment.request_id)
   throw Error('QA_POST_RENEWAL_AMENDMENT_NOT_VERIFIED');
  // Never acknowledge a paid post-upgrade renewal silently if the
  // separate signed webhook has not yet recorded its immutable evidence.
  // Delivery order is unspecified: return a retryable error until the
  // dedicated TEST renewal handler has verified and inserted it.
  if(event.type==='invoice.paid'){
   const {data:renewal,error:renewalError}=await createAdminSupabase()
    .from('enterprise_modular_qa_post_amendment_renewals')
    .select('stripe_event_id,stripe_invoice_id,organization_id,quote_id,quote_revision,stripe_subscription_id,amendment_request_id,seat_count,stripe_livemode,evidence_kind')
    .eq('stripe_invoice_id',invoice.id).eq('organization_id',intent.organizationId)
    .eq('quote_id',intent.quoteId).eq('stripe_subscription_id',subscriptionId)
    .maybeSingle();
   if(renewalError||!renewal)
    throw Error('QA_POST_RENEWAL_SIGNED_RECEIPT_PENDING');
   if(renewal.stripe_invoice_id!==invoice.id||
      renewal.organization_id!==intent.organizationId||
      renewal.quote_id!==intent.quoteId||
      renewal.quote_revision!==intent.quoteRevision||
      renewal.stripe_subscription_id!==subscriptionId||
      renewal.amendment_request_id!==amendment.request_id||
      renewal.seat_count!==amendment.requested_seats||
      renewal.stripe_livemode!==false||
      renewal.evidence_kind!=='renewal_after_amendment_paid_test'||
      !/^evt_[A-Za-z0-9]+$/.test(renewal.stripe_event_id))
    throw Error('QA_POST_RENEWAL_SIGNED_RECEIPT_MISMATCH');
  }
  // Never insert a changed-seat invoice into the initial annual ledger.
  return ignored();
 }
 if(subscription.items.data.length!==1||
    subscription.items.data[0]?.price?.id!==intent.priceId||
    subscription.items.data[0]?.quantity!==intent.seatCount||
    subscription.items.data[0]?.price.currency!=='mxn'||
    subscription.items.data[0]?.price.recurring?.interval!=='year')
  throw Error('TEST_EVENT_PRICE_OR_SEATS_MISMATCH');
 await requireApprovedSnapshot(intent);
 let evidence:TestReceipt['evidence_kind']='checkout_observed';
 let verifiedInvoice:ReturnType<typeof verifyAnnualTestInvoice>|null=null;
 const lifecycle=classifyEnterpriseTestLifecycle({
  eventType:event.type,subscriptionStatus:subscription.status,
  cancelAtPeriodEnd:subscription.cancel_at_period_end,
  currentPeriodEndEpochSec:subscription.items.data[0]?.current_period_end??null,
  invoiceBillingReason:invoice?.billing_reason??null,
  invoicePaid:invoice?.status==='paid',
  eventCreatedEpochSec:event.created
 });
 if(event.type==='invoice.paid'){
  if(!invoice||ref(invoice.customer)!==ref(subscription.customer))
   throw Error('TEST_EVENT_INVOICE_NOT_PAID_AS_QUOTED');
  const raw=invoice as Stripe.Invoice&{
   total_discount_amounts?:{amount:number}[];
   automatic_tax?:{status?:string|null};
  };
  const taxStatus=raw.automatic_tax?.status??'not_enabled';
  verifiedInvoice=verifyAnnualTestInvoice({
   currency:invoice.currency,expectedPretaxCents:intent.expectedAnnualCents,
   providerSubtotalCents:invoice.subtotal,providerTotalCents:invoice.total,
   providerAmountPaidCents:invoice.amount_paid,
   providerRemainingCents:invoice.amount_remaining,
   providerTaxCents:invoice.total-invoice.subtotal,
   automaticTaxStatus:taxStatus==='complete'?'complete':
     taxStatus==='failed'?'failed':
     taxStatus==='requires_location_inputs'?'requires_location_inputs':'not_enabled',
   hasDiscounts:(raw.total_discount_amounts??[]).some(x=>x.amount>0),
   status:invoice.status==='paid'?'paid':'open'
  });
  if(lifecycle.kind!=='initial_paid_test'&&lifecycle.kind!=='annual_renewal_paid_test')
   throw Error('TEST_EVENT_UNAPPROVED_INVOICE_REASON');
  evidence=lifecycle.kind==='annual_renewal_paid_test'?'renewal_paid_test':'paid_test';
 }else if(event.type==='invoice.payment_failed'){
  if(!invoice||invoice.currency!=='mxn'||
    invoice.subtotal!==intent.expectedAnnualCents||
    invoice.amount_due!==invoice.total||
    ref(invoice.customer)!==ref(subscription.customer))
   throw Error('TEST_EVENT_INVOICE_FAILED_MISMATCH');
  evidence='payment_failed_test';
 }else if(event.type==='customer.subscription.updated'||event.type==='customer.subscription.deleted'){
  if(!lifecycle.kind)return ignored();
  if(!['cancellation_scheduled_test','cancellation_reversed_test','canceled_test'].includes(lifecycle.kind))
   throw Error('TEST_EVENT_UNEXPECTED_SUBSCRIPTION_TRANSITION');
  evidence=lifecycle.kind as TestReceipt['evidence_kind'];
 }
 if(!/^evt_[A-Za-z0-9]+$/.test(event.id)||
    !Number.isSafeInteger(event.created)||event.created<=0)
  throw Error('TEST_EVENT_INVALID_ID');
 const receipt:TestReceipt={
  stripe_event_id:event.id,stripe_event_type:event.type,evidence_kind:evidence,
  organization_id:intent.organizationId,quote_id:intent.quoteId,
  quote_revision:intent.quoteRevision,checkout_session_id:intent.checkoutSessionId,
  stripe_price_id:intent.priceId,seat_count:intent.seatCount,
  expected_total_cents:intent.expectedAnnualCents,stripe_subscription_id:subscriptionId,
  stripe_invoice_id:invoice?invoice.id:null,
  currency:'mxn',stripe_livemode:false,stripe_event_created:date(event.created)
 };
 const saved=await saveSignedReceipt(receipt);
 if(verifiedInvoice&&invoice&&
    (evidence==='paid_test'||evidence==='renewal_paid_test')&&
    enterpriseTestPaidTermsEnabled()){
  const paidThrough=subscription.items.data[0]?.current_period_end;
  if(!Number.isSafeInteger(paidThrough)||!paidThrough||paidThrough<=0)
   throw Error('TEST_PAID_TERM_PERIOD_NOT_VERIFIED');
  await saveEnterpriseTestPaidTerm({
   stripeEventId:event.id,organizationId:intent.organizationId,
   quoteId:intent.quoteId,quoteRevision:intent.quoteRevision,
   checkoutSessionId:intent.checkoutSessionId,
   stripeSubscriptionId:subscriptionId,stripeInvoiceId:invoice.id,
   evidenceKind:evidence,stripePriceId:intent.priceId,seatCount:intent.seatCount,
   annualPretaxCents:verifiedInvoice.pretaxCents,
   verifiedTaxCents:verifiedInvoice.taxCents,
   verifiedTotalCents:verifiedInvoice.totalCents,
   paidThroughEpochSeconds:paidThrough
  });
 }
 return saved;
}
