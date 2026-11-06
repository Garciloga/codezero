import 'server-only';
import {createAdminSupabase} from './admin';
import {enterpriseQuoteReviewEnabled,reviewOwnerDetail} from './enterprise-quote-owner-review-server';
import {isUuid} from './workspace-sandbox';

/** Owner-only, read-only TEST receipt timeline. No billing or entitlement. */
export function enterpriseOwnerTestEvidenceEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseQuoteReviewEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_TEST_EVIDENCE_READ==='1';
}
export type OwnerTestEvidence={
 eventId:string;eventType:string;evidence:'checkout_observed'|'paid_test'|'renewal_paid_test'|'payment_failed_test'|'cancellation_scheduled_test'|'cancellation_reversed_test'|'canceled_test';
 invoiceId:string|null;subscriptionId:string;expectedAnnualCents:number;recordedAt:string;
 eventCreatedAt:string;
};
export async function readEnterpriseOwnerTestEvidence(quoteId:string,organizationId:string):
 Promise<{items:OwnerTestEvidence[];truncated:boolean}>{
 if(!enterpriseOwnerTestEvidenceEnabled())return {items:[],truncated:false};
 if(!isUuid(quoteId)||!isUuid(organizationId))throw Error('TEST_EVIDENCE_INVALID_QUOTE');
 const detail=await reviewOwnerDetail(quoteId); // Re-verifies platform owner on EVERY read.
 if(!detail||detail.quote.organizationId!==organizationId)
  throw Error('TEST_EVIDENCE_FORBIDDEN');
 const {data,error}=await createAdminSupabase().from('enterprise_modular_test_payment_receipts')
  .select('stripe_event_id,stripe_event_type,evidence_kind,stripe_invoice_id,stripe_subscription_id,expected_total_cents,stripe_event_created,recorded_at')
  .eq('organization_id',organizationId).eq('quote_id',quoteId)
  .order('recorded_at',{ascending:false}).limit(26);
 if(error)throw Error('TEST_EVIDENCE_READ_UNAVAILABLE');
 const rows=(data??[]).slice(0,25).map(x=>{
  if(!['checkout_observed','paid_test','renewal_paid_test','payment_failed_test','cancellation_scheduled_test','cancellation_reversed_test','canceled_test'].includes(x.evidence_kind))
   throw Error('TEST_EVIDENCE_INVALID_STATE');
  return {
   eventId:x.stripe_event_id,eventType:x.stripe_event_type,
   evidence:x.evidence_kind as OwnerTestEvidence['evidence'],
   invoiceId:x.stripe_invoice_id,subscriptionId:x.stripe_subscription_id,
   expectedAnnualCents:x.expected_total_cents,recordedAt:x.recorded_at,
   eventCreatedAt:x.stripe_event_created
  };
 });
 return {items:rows,truncated:(data?.length??0)>25};
}

/**
 * Optional read-only paid annual term trace. Disabled even when receipt
 * timeline is enabled, until the QA-only term table is verified.
 */
export function enterpriseOwnerPaidTermsReadEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseOwnerTestEvidenceEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_TEST_PAID_TERMS_READ==='1';
}
export type OwnerTestPaidTerm={
 eventId:string;invoiceId:string;subscriptionId:string;quoteRevision:number;
 organizationId:string;quoteId:string;priceId:string;
 kind:'paid_test'|'renewal_paid_test';seats:number;
 pretaxCents:number;taxCents:number;totalCents:number;
 paidThrough:string;recordedAt:string;
};
export async function readEnterpriseOwnerTestPaidTerms(
 quoteId:string,organizationId:string
):Promise<{items:OwnerTestPaidTerm[];truncated:boolean}>{
 if(!enterpriseOwnerPaidTermsReadEnabled())return {items:[],truncated:false};
 if(!isUuid(quoteId)||!isUuid(organizationId))throw Error('TEST_PAID_TERMS_INVALID_QUOTE');
 const detail=await reviewOwnerDetail(quoteId);
 if(!detail||detail.quote.organizationId!==organizationId)
  throw Error('TEST_PAID_TERMS_FORBIDDEN');
 const {data,error}=await createAdminSupabase().from('enterprise_modular_test_paid_terms')
  .select('stripe_event_id,stripe_invoice_id,stripe_subscription_id,organization_id,quote_id,quote_revision,stripe_price_id,evidence_kind,seat_count,annual_pretax_cents,verified_tax_cents,verified_total_cents,paid_through,recorded_at')
  .eq('organization_id',organizationId).eq('quote_id',quoteId)
  .order('recorded_at',{ascending:false}).limit(16);
 if(error)throw Error('TEST_PAID_TERMS_READ_UNAVAILABLE');
 const rows=(data??[]).slice(0,15).map(x=>{
  if(!['paid_test','renewal_paid_test'].includes(x.evidence_kind))
   throw Error('TEST_PAID_TERMS_INVALID_EVIDENCE');
  return {
   eventId:x.stripe_event_id,invoiceId:x.stripe_invoice_id,
   subscriptionId:x.stripe_subscription_id,quoteRevision:x.quote_revision,
   organizationId:x.organization_id,quoteId:x.quote_id,priceId:x.stripe_price_id,
   kind:x.evidence_kind as OwnerTestPaidTerm['kind'],seats:x.seat_count,
   pretaxCents:Number(x.annual_pretax_cents),
   taxCents:Number(x.verified_tax_cents),
   totalCents:Number(x.verified_total_cents),
   paidThrough:x.paid_through,recordedAt:x.recorded_at
  };
 });
 for(const r of rows)if(r.organizationId!==organizationId||r.quoteId!==quoteId||
  !isUuid(r.organizationId)||!isUuid(r.quoteId)||
  !/^price_[A-Za-z0-9]+$/.test(r.priceId)||
  ![r.pretaxCents,r.taxCents,r.totalCents,r.seats,r.quoteRevision].every(Number.isSafeInteger)||
  r.quoteRevision<1||
  r.totalCents!==r.pretaxCents+r.taxCents)
  throw Error('TEST_PAID_TERMS_AMOUNT_INVALID');
 return {items:rows,truncated:(data?.length??0)>15};
}
