import 'server-only';
import {createAdminSupabase} from './admin';
import {enterpriseStripeTestCheckoutEnabled} from './enterprise-stripe-test-checkout-server';

/**
 * QA-only immutable paid-term evidence. Never creates, extends or revokes
 * customer entitlements; live billing remains a separate, owner-controlled
 * implementation.
 */
export function enterpriseTestPaidTermsEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseStripeTestCheckoutEnabled(env)&&
  env.GARCILOGA_ENTERPRISE_STRIPE_TEST_WEBHOOKS==='1'&&
  env.GARCILOGA_ENTERPRISE_TEST_PAID_TERMS==='1';
}
export type VerifiedTestPaidTerm={
 stripeEventId:string;organizationId:string;quoteId:string;quoteRevision:number;
 checkoutSessionId:string;stripeSubscriptionId:string;stripeInvoiceId:string;
 evidenceKind:'paid_test'|'renewal_paid_test';stripePriceId:string;
 seatCount:number;annualPretaxCents:number;verifiedTaxCents:number;
 verifiedTotalCents:number;paidThroughEpochSeconds:number;
};
const id=(s:string,prefix:string)=>new RegExp('^'+prefix+'[A-Za-z0-9]+$').test(s);
function validate(t:VerifiedTestPaidTerm){
 if(!id(t.stripeEventId,'evt_')||!id(t.checkoutSessionId,'cs_test_')||
    !id(t.stripeSubscriptionId,'sub_')||!id(t.stripeInvoiceId,'in_')||
    !id(t.stripePriceId,'price_')||
    !Number.isSafeInteger(t.quoteRevision)||t.quoteRevision<1||
    !Number.isSafeInteger(t.seatCount)||t.seatCount<5||t.seatCount>100000||
    !Number.isSafeInteger(t.annualPretaxCents)||t.annualPretaxCents<=0||
    !Number.isSafeInteger(t.verifiedTaxCents)||t.verifiedTaxCents<0||
    !Number.isSafeInteger(t.verifiedTotalCents)||
    t.verifiedTotalCents!==t.annualPretaxCents+t.verifiedTaxCents||
    !Number.isSafeInteger(t.paidThroughEpochSeconds)||t.paidThroughEpochSeconds<=0)
  throw Error('TEST_PAID_TERM_INVALID');
}
const fields='stripe_event_id,organization_id,quote_id,quote_revision,checkout_session_id,stripe_subscription_id,stripe_invoice_id,evidence_kind,stripe_price_id,seat_count,annual_pretax_cents,verified_tax_cents,verified_total_cents,paid_through';
const same=(t:VerifiedTestPaidTerm,other:Record<string,unknown>)=>
 other.stripe_event_id===t.stripeEventId&&other.organization_id===t.organizationId&&
 other.quote_id===t.quoteId&&other.quote_revision===t.quoteRevision&&
 other.checkout_session_id===t.checkoutSessionId&&
 other.stripe_subscription_id===t.stripeSubscriptionId&&
 other.stripe_invoice_id===t.stripeInvoiceId&&
 other.evidence_kind===t.evidenceKind&&other.stripe_price_id===t.stripePriceId&&
 other.seat_count===t.seatCount&&
 Number(other.annual_pretax_cents)===t.annualPretaxCents&&
 Number(other.verified_tax_cents)===t.verifiedTaxCents&&
 Number(other.verified_total_cents)===t.verifiedTotalCents&&
 Date.parse(String(other.paid_through))===t.paidThroughEpochSeconds*1000;

/**
 * Called ONLY after signature verification, provider lookup, owner approval,
 * price/tenant validation and durable invoice.paid receipt insertion.
 * Duplicates are harmless, but an altered invoice or tenant is rejected.
 */
export async function saveEnterpriseTestPaidTerm(
 t:VerifiedTestPaidTerm
):Promise<'recorded'|'duplicate'>{
 if(!enterpriseTestPaidTermsEnabled())throw Error('TEST_PAID_TERMS_DISABLED');
 validate(t);
 const admin=createAdminSupabase();
 const {error}=await admin.from('enterprise_modular_test_paid_terms').insert({
  stripe_event_id:t.stripeEventId,organization_id:t.organizationId,
  quote_id:t.quoteId,quote_revision:t.quoteRevision,
  checkout_session_id:t.checkoutSessionId,
  stripe_subscription_id:t.stripeSubscriptionId,stripe_invoice_id:t.stripeInvoiceId,
  evidence_kind:t.evidenceKind,stripe_price_id:t.stripePriceId,
  seat_count:t.seatCount,annual_pretax_cents:t.annualPretaxCents,
  verified_tax_cents:t.verifiedTaxCents,verified_total_cents:t.verifiedTotalCents,
  paid_through:new Date(t.paidThroughEpochSeconds*1000).toISOString(),
  stripe_livemode:false
 });
 if(!error)return 'recorded';
 if(error.code!=='23505')throw Error('TEST_PAID_TERM_STORAGE_UNAVAILABLE');
 const {data:existing,error:readError}=await admin.from('enterprise_modular_test_paid_terms')
  .select(fields).eq('stripe_event_id',t.stripeEventId).maybeSingle();
 if(readError||!existing||!same(t,existing))
  throw Error('TEST_PAID_TERM_DUPLICATE_MISMATCH');
 return 'duplicate';
}
