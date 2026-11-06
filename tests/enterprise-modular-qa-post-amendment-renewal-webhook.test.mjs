import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewQaPostAmendmentRenewalPaidEvidence}
 from '../lib/enterprise-qa-post-amendment-renewal-invoice-policy.ts';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const now=Math.floor(Date.parse('2027-11-06T10:00:00Z')/1000);
const start=Math.floor(Date.parse('2027-11-05T12:00:00Z')/1000);
const end=Math.floor(Date.parse('2028-11-05T12:00:00Z')/1000);
const upgradePaid=Math.floor(Date.parse('2027-03-20T12:00:00Z')/1000);
const paidAt=start+120;
const base={
 organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6048',
 quoteId:'dac91a37-5e70-4a9d-94d4-d282cf2c4d84',quoteRevision:4,
 amendmentRequestId:'3ee1c287-6a4e-4e29-b952-d7b67361c136',
 subscriptionId:'sub_TestAnnual7',priceId:'price_TestAnnual7',
 originalAnnualInvoiceId:'in_FirstAnnual1',
 amendmentInvoiceId:'in_Upgrade7',renewalInvoiceId:'in_NextAnnual8',
 stripeEventId:'evt_NextAnnual8',originalPaidThroughEpochSec:start,
 amendmentPaidAtEpochSec:upgradePaid,
 periodStartEpochSec:start,periodEndEpochSec:end,
 invoicePaidAtEpochSec:paidAt,eventCreatedEpochSec:paidAt+5,
 seatCount:8,unitAmountCents:96000,subtotalCents:768000,
 taxCents:122880,totalCents:890880,
 amountPaidCents:890880,amountRemainingCents:0,
 invoiceReason:'subscription_cycle',invoiceStatus:'paid',
 currency:'mxn',livemode:false,collectionMethod:'charge_automatically',
 paidOutOfBand:false,automaticTaxStatus:'complete',hasDiscounts:false,
 signedWebhookVerified:true,providerInvoiceVerified:true,
 providerSubscriptionVerified:true,tenantLedgerVerified:true
};
const verify=(change={})=>reviewQaPostAmendmentRenewalPaidEvidence({
 evidence:{...base,...change},nowEpochSec:now
});
test('paid TEST annual renewal after 5 to 8 seats creates evidence ONLY',()=>{
 const r=verify();
 assert.equal(r.evidenceKind,'renewal_after_amendment_paid_test');
 assert.equal(r.invoiceId,base.renewalInvoiceId);
 assert.equal(r.totalCents,890880);
 assert.equal(r.mayAppendQaEvidence,true);
 for(const key of ['createsCharge','updatesSubscription',
  'grantsEntitlements','changesLegacyContracts'])
  assert.equal(r[key],false,key);
});
test('original annual, amended invoice and new renewal must be distinct',()=>{
 for(const change of [
  {renewalInvoiceId:base.amendmentInvoiceId},
  {renewalInvoiceId:base.originalAnnualInvoiceId},
  {amendmentInvoiceId:base.originalAnnualInvoiceId},
  {subscriptionId:'wrong'},{stripeEventId:'wrong'},
  {organizationId:'wrong'},{amendmentRequestId:'wrong'},
  {priceId:'wrong'},{quoteRevision:0},{seatCount:5}
 ])assert.throws(()=>verify(change),/QA_POST_RENEWAL_IDENTITY_INVALID/);
});
test('manual, unpaid, renewal in USD and Stripe Live cannot be signed paid evidence',()=>{
 for(const change of [
  {livemode:true},{invoiceReason:'subscription_update'},
  {invoiceReason:'subscription_create'},{invoiceStatus:'open'},
  {currency:'usd'},{paidOutOfBand:true},
  {collectionMethod:'send_invoice'}
 ])assert.throws(()=>verify(change),/QA_POST_RENEWAL_STRIPE_STATUS_INVALID/);
});
test('signed webhook, provider lookups and tenant ledger are all required',()=>{
 for(const key of ['signedWebhookVerified','providerInvoiceVerified',
  'providerSubscriptionVerified','tenantLedgerVerified'])
  assert.throws(()=>verify({[key]:false}),
   /QA_POST_RENEWAL_VERIFIED_EVIDENCE_MISSING/,key);
});
test('reject invoices before the paid upgrade and periods shorter than 300 or longer than 380 days',()=>{
 for(const change of [
  {originalPaidThroughEpochSec:start+1},
  {amendmentPaidAtEpochSec:start+1},
  {periodStartEpochSec:start-1},
  {periodStartEpochSec:upgradePaid-1},
  {periodEndEpochSec:start+299*86400},
  {periodEndEpochSec:start+381*86400},
  {invoicePaidAtEpochSec:start-2},
  {eventCreatedEpochSec:paidAt-1},
  {invoicePaidAtEpochSec:now+400},
  {eventCreatedEpochSec:now+400},
  {periodEndEpochSec:start-1}
 ])assert.throws(()=>verify(change),
  /QA_POST_RENEWAL_PERIOD_OR_ORDER_INVALID/,JSON.stringify(change));
});
test('reject incorrectly priced annual seats, partial payment, credits and discounts',()=>{
 for(const change of [
  {subtotalCents:5*96000},{seatCount:9},
  {unitAmountCents:0},{unitAmountCents:Infinity},
  {taxCents:-1},{taxCents:NaN},{totalCents:200},
  {amountPaidCents:890879},{amountRemainingCents:1},
  {hasDiscounts:true}
 ])assert.throws(()=>verify(change),
  /QA_POST_RENEWAL_AMOUNT_INVALID/,JSON.stringify(change));
});
test('positive tax must be confirmed; zero tax can be explicitly not enabled',()=>{
 assert.throws(()=>verify({automaticTaxStatus:'failed'}),
  /QA_POST_RENEWAL_TAX_NOT_CERTIFIED/);
 assert.throws(()=>verify({automaticTaxStatus:null}),
  /QA_POST_RENEWAL_TAX_NOT_CERTIFIED/);
 assert.equal(verify({taxCents:0,totalCents:768000,
  amountPaidCents:768000,automaticTaxStatus:null}).taxCents,0);
});
test('dedicated endpoint verifies raw Stripe signature, independent TEST secret and retries errors',()=>{
 const route=read('app/api/enterprise-modular/test-post-amendment-renewal-webhook/route.ts');
 const service=read('lib/enterprise-qa-post-amendment-renewal-webhook-server.ts');
 assert.match(route,/stripe\.webhooks\.constructEvent\(body,signature,secret\)/);
 assert.match(route,/STRIPE_TEST_POST_AMENDMENT_RENEWAL_WEBHOOK_SECRET/);
 assert.match(route,/Buffer\.byteLength\(body,'utf8'\)>262144/);
 assert.match(route,/Retry-After/);
 assert.match(route,/event\.livemode/);
 assert.match(service,/enterpriseQaSeatOwnerDecisionsEnabled\(env\)/);
 assert.match(service,/GARCILOGA_ENTERPRISE_QA_POST_AMENDMENT_RENEWAL_SCHEMA_VERIFIED==='1'/);
 assert.match(service,/GARCILOGA_ENTERPRISE_QA_POST_AMENDMENT_RENEWAL_WEBHOOKS==='1'/);
 assert.match(service,/stripe\.invoices\.retrieve\(notified\.id,\{expand:\['payments'\]\}\)/);
 assert.match(service,/stripe\.subscriptions\.retrieve\(subscriptionId\)/);
 assert.match(service,/stripe\.checkout\.sessions\.retrieve/);
 assert.match(service,/readEnterpriseTestIntent\(/);
 assert.match(service,/reviewQaPostAmendmentRenewalPaidEvidence\(/);
 assert.match(service,/stripe\.lines\.|invoice\.lines\.has_more/);
 assert.match(service,/QA_POST_RENEWAL_DUPLICATE_CONFLICT/);
 assert.match(service,/\.from\('enterprise_modular_qa_post_amendment_renewals'\)/);
 assert.doesNotMatch(service,/stripe\.subscriptions\.update\(|stripe\.invoices\.pay\(|refunds\.create\(|organization_module_entitlements/);
});
test('original TEST webhook yields only when separate signed renewal writer and paid amendment both exist',()=>{
 const annual=read('lib/enterprise-test-webhook-server.ts');
 assert.match(annual,/enterpriseQaPostAmendmentRenewalWebhookEnabled\(\)/);
 assert.match(annual,/QA_POST_RENEWAL_AMENDMENT_NOT_VERIFIED/);
 assert.match(annual,/QA_POST_RENEWAL_SIGNED_RECEIPT_PENDING/);
 assert.match(annual,/QA_POST_RENEWAL_SIGNED_RECEIPT_MISMATCH/);
 assert.match(annual,/event\.type==='invoice\.paid'/);
 assert.match(annual,/\.from\('enterprise_modular_qa_post_amendment_renewals'\)/);
 assert.match(annual,/QA_POST_RENEWAL_WRITER_NOT_ENABLED/);
 assert.match(annual,/enterprise_modular_qa_seat_amendment_invoices/);
 assert.match(annual,/return ignored\(\)/);
});
test('proposed independent renewal ledger is tenant scoped, write-once, and never grants licenses',()=>{
 const sql=read('docs/commercial/sql/ENTERPRISE_QA_SEAT_POST_AMENDMENT_RENEWAL_LEDGER_REVIEW_ONLY_20261105.sql');
 const runner=read('scripts/enterprise-modular-offline-check.mjs');
 assert.match(sql,/REVIEW ONLY/);
 assert.match(sql,/stripe_event_id text PRIMARY KEY/);
 assert.match(sql,/stripe_invoice_id text NOT NULL UNIQUE/);
 assert.match(sql,/CHECK\(subtotal_cents=annual_unit_cents\*seat_count\)/);
 assert.match(sql,/QA_POST_AMENDMENT_RENEWAL_ORIGIN_MISMATCH/);
 assert.match(sql,/QA_POST_AMENDMENT_RENEWAL_PERIOD_REPLAY/);
 assert.match(sql,/BEFORE INSERT OR UPDATE OR DELETE/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/REVOKE ALL ON public.enterprise_modular_qa_post_amendment_renewals/);
 assert.match(sql,/GRANT SELECT,INSERT ON public.enterprise_modular_qa_post_amendment_renewals/);
 assert.doesNotMatch(sql,/organization_module_entitlements|stripe\.subscriptions\.update|refunds\.create/i);
 assert.match(runner,/enterprise-modular-qa-post-amendment-renewal-webhook\.test\.mjs/);
});
