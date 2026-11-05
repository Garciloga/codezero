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
};
export async function readEnterpriseOwnerTestEvidence(quoteId:string,organizationId:string):
 Promise<{items:OwnerTestEvidence[];truncated:boolean}>{
 if(!enterpriseOwnerTestEvidenceEnabled())return {items:[],truncated:false};
 if(!isUuid(quoteId)||!isUuid(organizationId))throw Error('TEST_EVIDENCE_INVALID_QUOTE');
 const detail=await reviewOwnerDetail(quoteId); // Re-verifies platform owner on EVERY read.
 if(!detail||detail.quote.organizationId!==organizationId)
  throw Error('TEST_EVIDENCE_FORBIDDEN');
 const {data,error}=await createAdminSupabase().from('enterprise_modular_test_payment_receipts')
  .select('stripe_event_id,stripe_event_type,evidence_kind,stripe_invoice_id,stripe_subscription_id,expected_total_cents,recorded_at')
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
   expectedAnnualCents:x.expected_total_cents,recordedAt:x.recorded_at
  };
 });
 return {items:rows,truncated:(data?.length??0)>25};
}
