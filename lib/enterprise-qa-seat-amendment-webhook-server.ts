import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {enterpriseQaSeatOwnerDecisionsEnabled} from './enterprise-qa-seat-request-server';
import {readEnterpriseTestIntent} from './enterprise-test-checkout-intent-server';
import {verifyEnterpriseQaSeatAmendmentInvoice} from './enterprise-qa-seat-amendment-invoice-policy.ts';
import {isUuid} from './workspace-sandbox';
import {enterpriseInvoiceSubscriptionSnapshot} from './enterprise-qa-seat-invoice-metadata.ts';

/**
 * SECOND independent Stripe TEST webhook. It does not modify the original
 * annual invoice handler, any subscription, paid contract or entitlement.
 * Requires its own signing secret (the ordinary TEST webhook secret is NOT
 * accepted as fallback). Disabled by default in every environment.
 */
export function enterpriseQaSeatAmendmentWebhookEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseQaSeatOwnerDecisionsEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_AMENDMENT_INVOICES_SCHEMA_VERIFIED==='1'&&
  env.GARCILOGA_ENTERPRISE_QA_SEAT_AMENDMENT_WEBHOOKS==='1'&&
  typeof env.STRIPE_TEST_SECRET_KEY==='string'&&
  env.STRIPE_TEST_SECRET_KEY.startsWith('sk_test_')&&
  typeof env.STRIPE_TEST_SEAT_AMENDMENT_WEBHOOK_SECRET==='string'&&
  env.STRIPE_TEST_SEAT_AMENDMENT_WEBHOOK_SECRET.startsWith('whsec_');
}
type SavedEvidence={
 stripe_event_id:string;stripe_invoice_id:string;request_id:string;
 organization_id:string;quote_id:string;quote_revision:number;
 stripe_subscription_id:string;annual_invoice_id:string;
 original_seats:number;requested_seats:number;
 amount_due_cents:number;amount_paid_cents:number;subtotal_cents:number;tax_cents:number;
};
const receiptFields='stripe_event_id,stripe_invoice_id,request_id,organization_id,quote_id,quote_revision,stripe_subscription_id,annual_invoice_id,original_seats,requested_seats,amount_due_cents,amount_paid_cents,subtotal_cents,tax_cents';
const stripeRef=(v:{id:string}|string|null|undefined)=>typeof v==='string'?v:v?.id??null;
function signedBinding(m:Stripe.Metadata|null|undefined,p:{
 organizationId:string;quoteId:string;quoteRevision:number;
 requestId:string;subscriptionId:string;seats:number;annualInvoiceId:string;
}){
 return m?.type==='enterprise_modular_test'&&
  m.seat_change_type==='enterprise_modular_test_seat_amendment'&&
  m.organization_id===p.organizationId&&m.quote_id===p.quoteId&&
  m.quote_revision===String(p.quoteRevision)&&
  m.seat_change_request_id===p.requestId&&
  m.subscription_id===p.subscriptionId&&
  m.requested_seats===String(p.seats)&&
  m.original_annual_invoice_id===p.annualInvoiceId;
}
function sameSaved(a:SavedEvidence,b:SavedEvidence):boolean{
 return a.stripe_event_id===b.stripe_event_id&&
  a.stripe_invoice_id===b.stripe_invoice_id&&a.request_id===b.request_id&&
  a.organization_id===b.organization_id&&a.quote_id===b.quote_id&&
  a.quote_revision===b.quote_revision&&
  a.stripe_subscription_id===b.stripe_subscription_id&&
  a.annual_invoice_id===b.annual_invoice_id&&
  a.original_seats===b.original_seats&&a.requested_seats===b.requested_seats&&
  Number(a.amount_due_cents)===b.amount_due_cents&&
  Number(a.amount_paid_cents)===b.amount_paid_cents&&
  Number(a.subtotal_cents)===b.subtotal_cents&&Number(a.tax_cents)===b.tax_cents;
}
export type AmendmentWebhookResult={
 received:true;ignored?:true;duplicate?:true;recorded?:'seat_increase_paid_test';
 createsCharge:false;mutatesSubscription:false;grantsEntitlements:false;
};
const ignored=():AmendmentWebhookResult=>({
 received:true,ignored:true,createsCharge:false,mutatesSubscription:false,
 grantsEntitlements:false
});

export async function handleVerifiedQaSeatAmendmentEvent(
 stripe:Stripe,event:Stripe.Event
):Promise<AmendmentWebhookResult>{
 if(!enterpriseQaSeatAmendmentWebhookEnabled())
  throw Error('QA_SEAT_AMENDMENT_WEBHOOK_DISABLED');
 if(event.livemode)throw Error('LIVE_EVENT_FORBIDDEN');
 if(event.type!=='invoice.paid')return ignored();
 const notified=event.data.object as Stripe.Invoice;
 // Subscription pending updates may apply metadata only after payment.
 // Use the signed provider invoice's subscription identity and an immutable
 // DB execution reservation, not browser-supplied invoice.metadata.
 if(notified.billing_reason!=='subscription_update')return ignored();
 if(!/^evt_[A-Za-z0-9]+$/.test(event.id)||
    !Number.isSafeInteger(event.created)||event.created<=0||
    !/^in_[A-Za-z0-9]+$/.test(notified.id))
  throw Error('QA_SEAT_AMENDMENT_EVENT_ID_INVALID');
 const notifiedSubscriptionId=stripeRef(notified.parent?.subscription_details?.subscription);
 if(!notifiedSubscriptionId||!/^sub_[A-Za-z0-9]+$/.test(notifiedSubscriptionId))
  throw Error('QA_SEAT_AMENDMENT_SUBSCRIPTION_MISSING');
 const admin=createAdminSupabase();
 const {data:reservation,error:reservationError}=await admin
  .from('enterprise_modular_qa_seat_test_execution_reservations')
  .select('request_id,organization_id,stripe_subscription_id,reserved_at')
  .eq('stripe_subscription_id',notifiedSubscriptionId).maybeSingle();
 if(reservationError)throw Error('QA_SEAT_AMENDMENT_RESERVATION_READ_FAILED');
 if(!reservation)return ignored();
 if(!isUuid(reservation.request_id)||!isUuid(reservation.organization_id)||
    reservation.stripe_subscription_id!==notifiedSubscriptionId||
    !Number.isFinite(Date.parse(reservation.reserved_at))||
    event.created*1000+3000<Date.parse(reservation.reserved_at))
  throw Error('QA_SEAT_AMENDMENT_RESERVATION_MISMATCH');
 const requestId=reservation.request_id;
 const meta=enterpriseInvoiceSubscriptionSnapshot(notified);
 if(meta?.type!=='enterprise_modular_test')
  throw Error('QA_SEAT_AMENDMENT_ORIGINAL_METADATA_MISSING');
 const {data:req,error:reqError}=await admin
  .from('enterprise_modular_qa_seat_change_requests')
  .select('request_id,organization_id,quote_id,quote_revision,stripe_checkout_session_id,stripe_subscription_id,stripe_price_id,old_seats,requested_seats,direction,current_paid_through,stripe_livemode')
  .eq('request_id',requestId).maybeSingle();
 if(reqError||!req||req.direction!=='increase'||req.stripe_livemode!==false||
    req.organization_id!==reservation.organization_id||
    req.stripe_subscription_id!==notifiedSubscriptionId)
  throw Error('QA_SEAT_AMENDMENT_REQUEST_UNAVAILABLE');
 const {data:review,error:reviewError}=await admin
  .from('enterprise_modular_qa_seat_change_reviews')
  .select('owner_id,review_kind,reviewed_at,organization_id')
  .eq('request_id',requestId).eq('organization_id',req.organization_id).maybeSingle();
 if(reviewError||!review||review.review_kind!=='approve_for_qa_review')
  throw Error('QA_SEAT_AMENDMENT_OWNER_REVIEW_REQUIRED');
 const {data:term,error:termError}=await admin
  .from('enterprise_modular_test_paid_terms')
  .select('stripe_invoice_id,organization_id,quote_id,quote_revision,stripe_subscription_id,checkout_session_id,stripe_price_id,seat_count,paid_through,stripe_livemode')
  .eq('stripe_invoice_id',meta.original_annual_invoice_id??'')
  .eq('organization_id',req.organization_id).eq('quote_id',req.quote_id)
  .eq('quote_revision',req.quote_revision)
  .eq('stripe_subscription_id',req.stripe_subscription_id)
  .eq('checkout_session_id',req.stripe_checkout_session_id)
  .eq('stripe_price_id',req.stripe_price_id)
  .eq('seat_count',req.old_seats).eq('stripe_livemode',false)
  .gte('paid_through',req.current_paid_through).maybeSingle();
 if(termError||!term||term.stripe_livemode!==false)
  throw Error('QA_SEAT_AMENDMENT_ANNUAL_PAID_TERM_REQUIRED');
 const bind={
  organizationId:req.organization_id,quoteId:req.quote_id,
  quoteRevision:req.quote_revision,requestId:req.request_id,
  subscriptionId:req.stripe_subscription_id,
  seats:req.requested_seats,annualInvoiceId:term.stripe_invoice_id
 };
 // A snapshot with amendment fields MUST be exactly bound. If pending
 // metadata was not yet applied, the unique DB reservation is authoritative.
 if(meta.seat_change_type!==undefined&&!signedBinding(meta,bind))
  throw Error('QA_SEAT_AMENDMENT_SIGNED_METADATA_MISMATCH');
 const originalIntent=await readEnterpriseTestIntent(
  (await stripe.subscriptions.retrieve(req.stripe_subscription_id)).metadata?.test_request_key??''
 );
 if(!originalIntent||originalIntent.organizationId!==req.organization_id||
    originalIntent.quoteId!==req.quote_id||
    originalIntent.quoteRevision!==req.quote_revision||
    originalIntent.checkoutSessionId!==req.stripe_checkout_session_id||
    originalIntent.seatCount!==req.old_seats||
    originalIntent.priceId!==req.stripe_price_id)
  throw Error('QA_SEAT_AMENDMENT_ORIGINAL_INTENT_CHANGED');

 const invoice=await stripe.invoices.retrieve(notified.id);
 const subscriptionId=stripeRef(invoice.parent?.subscription_details?.subscription);
 const sub=await stripe.subscriptions.retrieve(req.stripe_subscription_id);
 const session=await stripe.checkout.sessions.retrieve(req.stripe_checkout_session_id);
 if(invoice.id!==notified.id||invoice.livemode!==false||
    sub.livemode!==false||sub.id!==req.stripe_subscription_id||
    subscriptionId!==sub.id||
    stripeRef(invoice.customer)!==stripeRef(sub.customer)||
    session.livemode!==false||session.mode!=='subscription'||
    session.status!=='complete'||stripeRef(session.subscription)!==sub.id||
    sub.metadata?.type!=='enterprise_modular_test'||
    sub.metadata?.seat_change_type!=='enterprise_modular_test_seat_amendment'||
    sub.metadata?.seat_change_request_id!==req.request_id||
    sub.metadata?.test_request_key!==originalIntent.requestKey||
    sub.metadata?.organization_id!==req.organization_id||
    sub.metadata?.quote_id!==req.quote_id||
    sub.status!=='active'||sub.cancel_at_period_end||
    sub.items.data.length!==1||
    sub.items.data[0]?.price.id!==req.stripe_price_id||
    sub.items.data[0]?.price.currency!=='mxn'||
    sub.items.data[0]?.price.recurring?.interval!=='year'||
    sub.items.data[0]?.quantity!==req.requested_seats||
    stripeRef(sub.latest_invoice)!==invoice.id||
    sub.items.data[0]?.current_period_end===undefined||
    sub.items.data[0].current_period_end*1000<Date.parse(req.current_paid_through))
  throw Error('QA_SEAT_AMENDMENT_PROVIDER_MISMATCH');
 const providerSnapshot=enterpriseInvoiceSubscriptionSnapshot(invoice);
 if(providerSnapshot?.type!=='enterprise_modular_test'||
    providerSnapshot.seat_change_type!==undefined&&
     !signedBinding(providerSnapshot,bind))
  throw Error('QA_SEAT_AMENDMENT_PROVIDER_METADATA_MISMATCH');
 const tax=invoice.total-invoice.subtotal;
 const raw=invoice as Stripe.Invoice&{
  paid_out_of_band?:boolean;
  automatic_tax?:{status?:string|null};
  total_discount_amounts?:{amount:number}[];
 };
 const amountStatus=verifyEnterpriseQaSeatAmendmentInvoice({
  evidence:{
   organizationId:req.organization_id,quoteId:req.quote_id,
   quoteRevision:req.quote_revision,requestId:req.request_id,
   subscriptionId:sub.id,originalAnnualInvoiceId:term.stripe_invoice_id,
   invoiceId:invoice.id,eventId:event.id,oldSeats:req.old_seats,
   newSeats:req.requested_seats,billingReason:invoice.billing_reason??'',
   currency:invoice.currency,livemode:invoice.livemode,
   invoiceStatus:invoice.status??'',collectionMethod:invoice.collection_method,
   paidOutOfBand:raw.paid_out_of_band===true,
   amountDueCents:invoice.amount_due,amountPaidCents:invoice.amount_paid,
   amountRemainingCents:invoice.amount_remaining,subtotalCents:invoice.subtotal,
   taxCents:tax,automaticTaxStatus:raw.automatic_tax?.status??null,
   hasDiscounts:(raw.total_discount_amounts??[]).some(x=>x.amount>0),
   signedEventVerified:true,providerInvoiceVerified:true,
   eventCreatedEpochSec:event.created,
   invoicePaidAtEpochSec:invoice.status_transitions?.paid_at??0,
   ownerReviewedAtEpochSec:Math.floor(Date.parse(review.reviewed_at)/1000),
   currentPaidThroughEpochMs:Date.parse(req.current_paid_through)
  },
  nowEpochMs:Date.now(),tenantSubscriptionVerified:true,
  annualTermVerified:true,ownerApprovalVerified:true
 });
 if(amountStatus.invoiceId!==invoice.id)
  throw Error('QA_SEAT_AMENDMENT_RECEIPT_MISMATCH');
 const row={
  stripe_event_id:event.id,stripe_invoice_id:invoice.id,request_id:req.request_id,
  organization_id:req.organization_id,quote_id:req.quote_id,
  quote_revision:req.quote_revision,stripe_subscription_id:sub.id,
  annual_invoice_id:term.stripe_invoice_id,original_seats:req.old_seats,
  requested_seats:req.requested_seats,
  event_created_at:new Date(event.created*1000).toISOString(),
  invoice_paid_at:new Date((invoice.status_transitions?.paid_at??0)*1000).toISOString(),
  paid_through:req.current_paid_through,
  amount_due_cents:invoice.amount_due,amount_paid_cents:invoice.amount_paid,
  subtotal_cents:invoice.subtotal,tax_cents:tax,
  currency:'mxn',stripe_livemode:false,
  evidence_kind:'seat_increase_paid_test'
 };
 const {error}=await admin.from('enterprise_modular_qa_seat_amendment_invoices')
  .insert(row);
 if(error){
  if(error.code!=='23505')throw Error('QA_SEAT_AMENDMENT_LEDGER_UNAVAILABLE');
  const prior=await admin.from('enterprise_modular_qa_seat_amendment_invoices')
   .select(receiptFields).eq('request_id',req.request_id).maybeSingle();
  const desired:SavedEvidence={
   stripe_event_id:event.id,stripe_invoice_id:invoice.id,request_id:req.request_id,
   organization_id:req.organization_id,quote_id:req.quote_id,
   quote_revision:req.quote_revision,stripe_subscription_id:sub.id,
   annual_invoice_id:term.stripe_invoice_id,
   original_seats:req.old_seats,requested_seats:req.requested_seats,
   amount_due_cents:invoice.amount_due,amount_paid_cents:invoice.amount_paid,
   subtotal_cents:invoice.subtotal,tax_cents:tax
  };
  if(prior.error||!prior.data||!sameSaved(prior.data as SavedEvidence,desired))
   throw Error('QA_SEAT_AMENDMENT_DUPLICATE_CONFLICT');
  return {received:true,duplicate:true,createsCharge:false,
   mutatesSubscription:false,grantsEntitlements:false};
 }
 return {received:true,recorded:'seat_increase_paid_test',
  createsCharge:false,mutatesSubscription:false,grantsEntitlements:false};
}
