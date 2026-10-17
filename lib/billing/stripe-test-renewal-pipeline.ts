import {inspectSignedStripeTestInvoiceEvent,type StripeWebhookVerifier} from './stripe-test-signed-event.ts';
import {fetchStripeTestPaidRenewal,type StripeTestReadOnlyGateway} from './stripe-test-renewal-fetch.ts';
import {verifyStripeTestRenewalReceipt,type ScheduledReduction,type RenewalPriceIds} from './verify-renewal-receipt.ts';
import {verifyStandardMxRenewalTax,type StandardMxRenewalTaxPolicy} from './stripe-test-renewal-tax.ts';

/**
 * Billing-owned, server-only, TEST-mode renewal evidence pipeline.
 * All provider objects are re-fetched after verifying the raw webhook.
 * The intent loader must use a trusted backend DB connection; it must NOT
 * accept browser-supplied tenant, plan, seat count or Stripe ownership.
 *
 * IMPORTANT: This is a read-only PREPARATION step, not a DB capability.
 * A later authorized transaction must lock ORDER -> ORGANIZATION -> INTENT,
 * recheck invoice uniqueness, current paid contract, actual+reserved seats,
 * role ownership and the intent's status BEFORE recording a receipt.
 * Never persist this output directly, treat it as a bearer token, or send
 * it as an entitlement to any client. No route or SQL write is performed.
 */
export type PaidRenewalLookup={
 findScheduledForPaidStripeRenewal:(
  key:{subscriptionId:string;customerId:string;scheduleId:string}
 )=>Promise<ScheduledReduction|null>;
 findApprovedStandardMxRenewalTax:(
  key:{organizationId:string;subscriptionId:string;periodStart:string}
 )=>Promise<StandardMxRenewalTaxPolicy|null>;
};
export type StripeTestRenewalPipelineInput={
 verifier:StripeWebhookVerifier;
 stripe:StripeTestReadOnlyGateway;
 lookup:PaidRenewalLookup;
 rawBody:string;
 stripeSignature:string;
 stripeWebhookSecret:string;
 approvedPriceIds:RenewalPriceIds;
 verifiedClock?:()=>string;
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function prepareStripeTestRenewalReceipt(input:StripeTestRenewalPipelineInput){
 if(!input||typeof input.lookup?.findScheduledForPaidStripeRenewal!=='function'||
    typeof input.lookup?.findApprovedStandardMxRenewalTax!=='function'||
    !input.approvedPriceIds||typeof input.approvedPriceIds.starter!=='string'||
    typeof input.approvedPriceIds.pro!=='string')
  throw Error('BILLING_TRUSTED_DEPENDENCIES_REQUIRED');

 // 1. Official Stripe SDK must validate the *original raw* webhook body.
 const signed=inspectSignedStripeTestInvoiceEvent(
  input.verifier,input.rawBody,input.stripeSignature,input.stripeWebhookSecret
 );
 // 2. Fresh independently retrieved TEST Invoice, Subscription, Schedule,
 //    InvoicePayment and PaymentIntent, all joined to the signed invoice ID.
 const paid=await fetchStripeTestPaidRenewal(input.stripe,signed,input.verifiedClock);
 if(!paid.scheduleId)throw Error('BILLING_SCHEDULE_NOT_VERIFIED');
 // 3. Server-only lookup keyed by STRIPE verified ownership, never tenant ID
 //    or client-provided snapshots. No DB locks held across Stripe network.
 const intent=await input.lookup.findScheduledForPaidStripeRenewal({
  subscriptionId:paid.subscriptionId,
  customerId:paid.customerId,
  scheduleId:paid.scheduleId
 });
 if(!intent||!uuid.test(intent.id)||!uuid.test(intent.organizationId))
  throw Error('BILLING_SCHEDULED_INTENT_NOT_FOUND');
 // 4. Exact approved plan/price, paid amount, one subscription line, invoice
 //    period == effectiveAt and still within paid period.
 const verified=verifyStripeTestRenewalReceipt(intent,paid,input.approvedPriceIds);
 // 5. Require a separately approved, server-fetched ordinary MX IVA policy.
 //    Exemptions and other fiscal regimes need reviewed handling, not a
 //    client-selected zero rate or a guessed Stripe tax percentage.
 const taxPolicy=await input.lookup.findApprovedStandardMxRenewalTax({
  organizationId:intent.organizationId,subscriptionId:intent.subscriptionId,
  periodStart:verified.periodStart
 });
 const tax=verifyStandardMxRenewalTax(taxPolicy,{
  organizationId:intent.organizationId,subscriptionId:intent.subscriptionId,
  periodStart:verified.periodStart,
  paidBaseCents:verified.paidBaseCents,paidTaxCents:verified.paidTaxCents,
  verifiedAt:paid.verifiedAt
 });
 // 6. Evidence for the LATER authorized, atomic SQL revalidation only.
 return Object.freeze({
  kind:'stripe_test_paid_renewal_ready_for_locked_revalidation' as const,
  ...verified,
  ...tax,
  organizationId:intent.organizationId,
  customerId:intent.customerId,
  targetSeats:intent.targetSeats,
  mayWriteDatabase:false as const,
  mayMutateStripe:false as const,
  requiresLockedOrderOrgIntentRevalidation:true as const,
  requiresCurrentSeatAndReservationCheck:true as const,
  requiresGlobalInvoiceAndEventDeduplication:true as const
 });
}
