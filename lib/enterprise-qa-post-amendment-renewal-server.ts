import 'server-only';
import Stripe from 'stripe';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {enterpriseQaSeatAmendmentEvidenceReadEnabled,readEnterpriseQaSeatAmendmentEvidence}
 from './enterprise-qa-seat-amendment-evidence-read-server';
import {reviewOwnerDetail} from './enterprise-quote-owner-review-server';
import {reviewQaPostAmendmentRenewal,type QaPostAmendmentRenewalReview}
 from './enterprise-qa-seat-renewal-continuity.ts';

/** Founder read-only TEST audit, never a payment or entitlement endpoint. */
export function enterpriseQaPostAmendmentRenewalReadEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseQaSeatAmendmentEvidenceReadEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_QA_POST_AMENDMENT_RENEWAL_READ==='1'&&
  typeof env.STRIPE_TEST_SECRET_KEY==='string'&&
  env.STRIPE_TEST_SECRET_KEY.startsWith('sk_test_');
}
const stripeRef=(x:{id:string}|string|null|undefined)=>
 typeof x==='string'?x:x?.id??null;
const ms=(v:string)=>Date.parse(v);

/**
 * Reads one approved QA amendment and its original annual paid term; then
 * checks the provider's current subscription and latest invoice with TEST
 * GET calls. A paid cycle here remains UNRECORDED until a new signed-event
 * renewal ledger exists; do not use the original Checkout FK.
 */
export async function readEnterpriseQaPostAmendmentRenewal(args:{
 organizationId:string;quoteId:string;requestId:string;
}):Promise<QaPostAmendmentRenewalReview|null>{
 if(!enterpriseQaPostAmendmentRenewalReadEnabled())return null;
 if(!isUuid(args.organizationId)||!isUuid(args.quoteId)||!isUuid(args.requestId))
  throw Error('QA_POST_AMENDMENT_RENEWAL_INVALID_SCOPE');
 const detail=await reviewOwnerDetail(args.quoteId);
 if(!detail||detail.quote.organizationId!==args.organizationId)
  throw Error('QA_POST_AMENDMENT_RENEWAL_OWNER_SCOPE_DENIED');
 const amendment=await readEnterpriseQaSeatAmendmentEvidence(args);
 if(!amendment)return null;
 const admin=createAdminSupabase();
 const [{data:request,error:requestError},{data:term,error:termError}]=await Promise.all([
  admin.from('enterprise_modular_qa_seat_change_requests')
   .select('request_id,organization_id,quote_id,quote_revision,stripe_subscription_id,stripe_price_id,old_seats,requested_seats,direction,stripe_livemode')
   .eq('request_id',args.requestId)
   .eq('organization_id',args.organizationId)
   .eq('quote_id',args.quoteId).maybeSingle(),
  admin.from('enterprise_modular_test_paid_terms')
   .select('stripe_invoice_id,organization_id,quote_id,quote_revision,stripe_subscription_id,stripe_price_id,seat_count,paid_through,stripe_livemode,evidence_kind')
   .eq('stripe_invoice_id',amendment.annualInvoiceId)
   .eq('organization_id',args.organizationId)
   .eq('quote_id',args.quoteId).maybeSingle()
 ]);
 if(requestError||termError||!request||!term)
  throw Error('QA_POST_AMENDMENT_RENEWAL_ORIGINAL_EVIDENCE_REQUIRED');
 if(request.request_id!==amendment.requestId||
    request.quote_revision!==amendment.quoteRevision||
    request.direction!=='increase'||request.stripe_livemode!==false||
    request.stripe_subscription_id!==amendment.subscriptionId||
    request.old_seats!==amendment.oldSeats||
    request.requested_seats!==amendment.requestedSeats||
    term.stripe_livemode!==false||
    !['paid_test','renewal_paid_test'].includes(term.evidence_kind)||
    term.stripe_subscription_id!==amendment.subscriptionId||
    term.quote_revision!==amendment.quoteRevision||
    term.stripe_price_id!==request.stripe_price_id||
    term.seat_count!==amendment.oldSeats||
    !Number.isFinite(ms(term.paid_through))||
    ms(term.paid_through)!==ms(amendment.paidAt)&&
     ms(term.paid_through)!==ms(amendment.eventCreatedAt)&&
     ms(term.paid_through)!==ms(amendment.paidAt)) {
  // The period is independently compared below to the immutable amendment.
  // Never trust a missing/mismatched annual term or request.
  throw Error('QA_POST_AMENDMENT_RENEWAL_EVIDENCE_MISMATCH');
 }
 const key=process.env.STRIPE_TEST_SECRET_KEY;
 if(!key?.startsWith('sk_test_'))throw Error('QA_POST_AMENDMENT_RENEWAL_TEST_KEY_REQUIRED');
 const stripe=new Stripe(key);
 const subscription=await stripe.subscriptions.retrieve(amendment.subscriptionId);
 const item=subscription.items.data[0];
 const latestId=stripeRef(subscription.latest_invoice);
 const invoice=latestId?await stripe.invoices.retrieve(latestId):null;
 const boundMeta=subscription.metadata;
 const provider={
  subscriptionId:subscription.id,
  organizationId:boundMeta?.organization_id??null,
  quoteId:boundMeta?.quote_id??null,
  quoteRevision:boundMeta?.quote_revision&&/^\d+$/.test(boundMeta.quote_revision)?
   Number(boundMeta.quote_revision):null,
  requestId:boundMeta?.seat_change_request_id??null,
  status:subscription.status,livemode:subscription.livemode,
  pendingUpdate:subscription.pending_update!==null,
  priceId:subscription.items.data.length===1?item?.price.id??'': '',
  currency:subscription.items.data.length===1?item?.price.currency??'':'',
  interval:subscription.items.data.length===1?item?.price.recurring?.interval??'':'',
  priceUnitAmountCents:subscription.items.data.length===1?
   item?.price.unit_amount??null:null,
  seats:subscription.items.data.length===1?item?.quantity??0:0,
  currentPeriodEndEpochMs:item?.current_period_end?
   item.current_period_end*1000:0
 };
 const latestInvoice=invoice?{
  invoiceId:invoice.id,
  subscriptionId:stripeRef(invoice.parent?.subscription_details?.subscription)??'',
  reason:invoice.billing_reason??'',
  livemode:invoice.livemode,
  currency:invoice.currency,status:invoice.status??'',
  subtotalCents:invoice.subtotal,totalCents:invoice.total,
  amountPaidCents:invoice.amount_paid,
  remainingCents:invoice.amount_remaining,
  paidAtEpochMs:invoice.status_transitions?.paid_at?
   invoice.status_transitions.paid_at*1000:null,
  createdAtEpochMs:invoice.created*1000,
  hasDiscounts:(invoice.total_discount_amounts??[]).some(x=>x.amount>0)
 }:null;
 const review=reviewQaPostAmendmentRenewal({
  original:{
   organizationId:args.organizationId,quoteId:args.quoteId,
   quoteRevision:amendment.quoteRevision,
   subscriptionId:amendment.subscriptionId,
   priceId:request.stripe_price_id,originalSeats:amendment.oldSeats,
   initialAnnualInvoiceId:amendment.annualInvoiceId,
   initialPaidThroughEpochMs:ms(term.paid_through),
   amendmentRequestId:amendment.requestId,
   amendmentInvoiceId:amendment.invoiceId,
   amendmentPaidEpochMs:ms(amendment.paidAt),
   updatedSeats:amendment.requestedSeats
  },
  provider,latestInvoice,nowEpochMs:Date.now()
 });
 return review;
}
