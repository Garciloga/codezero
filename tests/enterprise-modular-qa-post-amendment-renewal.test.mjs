import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {reviewQaPostAmendmentRenewal}
 from '../lib/enterprise-qa-seat-renewal-continuity.ts';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const now=Date.parse('2027-10-20T12:00:00Z');
const paidAt=Date.parse('2027-03-20T12:00:00Z');
const originalEnd=Date.parse('2027-11-05T12:00:00Z');
const renewedEnd=Date.parse('2028-11-05T12:00:00Z');
const original={
 organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6048',
 quoteId:'dac91a37-5e70-4a9d-94d4-d282cf2c4d84',
 quoteRevision:4,subscriptionId:'sub_Aab12',priceId:'price_Annual1',
 originalSeats:5,initialAnnualInvoiceId:'in_Annual1',
 initialPaidThroughEpochMs:originalEnd,
 amendmentRequestId:'3ee1c287-6a4e-4e29-b952-d7b67361c136',
 amendmentInvoiceId:'in_Upgrade1',amendmentPaidEpochMs:paidAt,
 updatedSeats:8
};
const provider={
 subscriptionId:original.subscriptionId,
 organizationId:original.organizationId,quoteId:original.quoteId,
 quoteRevision:original.quoteRevision,requestId:original.amendmentRequestId,
 subscriptionType:'enterprise_modular_test',status:'active',
 livemode:false,pendingUpdate:false,
 priceId:original.priceId,currency:'mxn',interval:'year',
 priceUnitAmountCents:96000,seats:8,currentPeriodEndEpochMs:originalEnd
};
const annual={
 invoiceId:'in_NextYear1',subscriptionId:original.subscriptionId,
 reason:'subscription_cycle',livemode:false,currency:'mxn',
 status:'paid',subtotalCents:8*96000,
 totalCents:8*96000+122880,amountPaidCents:8*96000+122880,
 remainingCents:0,paidAtEpochMs:originalEnd+20000,
 createdAtEpochMs:originalEnd+10000,hasDiscounts:false
};
const review=(changed={})=>reviewQaPostAmendmentRenewal({
 original,provider,latestInvoice:null,nowEpochMs:now,...changed
});
test('a paid upgrade is not a paid renewal before its next billing cycle',()=>{
 const r=review();
 assert.equal(r.state,'awaiting_next_renewal');
 assert.deepEqual(r.blockers,[]);
 assert.equal(r.originalAnnualSeats,5);
 assert.equal(r.verifiedAmendedSeats,8);
 for(const k of ['mayRecordRenewal','grantsEntitlements','updatesSubscription','changesLegacyContracts'])
  assert.equal(r[k],false,k);
});
test('latest Stripe invoice still is paid amendment, not annual renewal',()=>{
 const invoice={...annual,invoiceId:original.amendmentInvoiceId,
  reason:'subscription_update',createdAtEpochMs:paidAt,
  paidAtEpochMs:paidAt};
 const r=review({latestInvoice:invoice});
 assert.equal(r.state,'awaiting_next_renewal');
 assert.deepEqual(r.blockers,[]);
 assert.equal(r.latestRenewalInvoiceId,null);
});
test('fully paid new-year invoice still requires NEW signed ledger evidence',()=>{
 const r=review({provider:{...provider,currentPeriodEndEpochMs:renewedEnd},
  latestInvoice:annual,nowEpochMs:originalEnd+100000});
 assert.equal(r.state,'paid_renewal_requires_signed_ledger');
 assert.deepEqual(r.blockers,['QA_RENEWAL_SIGNED_EVENT_AND_DISTINCT_LEDGER_REQUIRED']);
 assert.equal(r.latestRenewalInvoiceId,annual.invoiceId);
 assert.equal(r.mayRecordRenewal,false);
 assert.equal(r.grantsEntitlements,false);
});
test('unpaid invoice never becomes renewal evidence',()=>{
 for(const changed of [
  {status:'open',amountPaidCents:0,remainingCents:annual.totalCents,paidAtEpochMs:null},
  {status:'paid',amountPaidCents:annual.totalCents-1,remainingCents:1},
  {status:'paid',amountPaidCents:annual.totalCents,remainingCents:0,paidAtEpochMs:null}
 ]){
  const r=review({provider:{...provider,currentPeriodEndEpochMs:renewedEnd},
   latestInvoice:{...annual,...changed}});
  assert.equal(r.state,'provider_renewal_payment_pending');
  assert.equal(r.mayRecordRenewal,false);
 }
});
test('price, new seats, type, pending update or tenant mismatch are conflicts',()=>{
 for(const bad of [
  {organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6049'},
  {quoteId:'dac91a37-5e70-4a9d-94d4-d282cf2c4d85'},
  {quoteRevision:5},{requestId:'3ee1c287-6a4e-4e29-b952-d7b67361c135'},
  {subscriptionType:'other'},{seats:5},{priceId:'price_Wrong'},
  {currency:'usd'},{interval:'month'},{priceUnitAmountCents:null},
  {pendingUpdate:true},{status:'past_due'},{livemode:true}
 ]){
  const r=review({provider:{...provider,...bad}});
  assert.equal(r.state,'conflicting_evidence',JSON.stringify(bad));
  assert.equal(r.mayRecordRenewal,false);
 }
});
test('reused annual or amendment invoice cannot certify renewal',()=>{
 for(const invoiceId of [original.initialAnnualInvoiceId,original.amendmentInvoiceId]){
  const r=review({provider:{...provider,currentPeriodEndEpochMs:renewedEnd},
   latestInvoice:{...annual,invoiceId}});
  assert.equal(r.state,'conflicting_evidence');
  assert.ok(r.blockers.includes('QA_RENEWAL_INVOICE_IDENTITY_CONFLICT'));
 }
});
test('renewal must be annual cycle, with new seats and full annual pretax amount',()=>{
 for(const bad of [
  {subtotalCents:5*96000},
  {totalCents:100},{hasDiscounts:true},
  {createdAtEpochMs:paidAt-1000},
  {paidAtEpochMs:paidAt-1000},
  {reason:'manual'},{currency:'usd'},{subscriptionId:'sub_Other'},
  {livemode:true}
 ]){
  const r=review({provider:{...provider,currentPeriodEndEpochMs:renewedEnd},
   latestInvoice:{...annual,...bad}});
  assert.equal(r.state,'conflicting_evidence',JSON.stringify(bad));
 }
});
test('renewal cycle must advance past original paid term',()=>{
 const r=review({provider,latestInvoice:annual});
 assert.equal(r.state,'conflicting_evidence');
 assert.ok(r.blockers.includes('QA_RENEWAL_INVOICE_TOTAL_INVALID'));
});
test('invalid original signed scope fails closed',()=>{
 for(const bad of [
  {quoteId:'wrong'}, {initialAnnualInvoiceId:'bad'},
  {amendmentInvoiceId:original.initialAnnualInvoiceId},
  {updatedSeats:5},{originalSeats:4},{initialPaidThroughEpochMs:paidAt-1},
  {amendmentRequestId:'wrong'}
 ]){
  assert.throws(()=>review({original:{...original,...bad}}),
   /QA_RENEWAL_AMENDMENT_INPUT_INVALID/);
 }
});
test('founder read-only QA server verifies immutable annual term, request and latest provider invoice',()=>{
 const server=read('lib/enterprise-qa-post-amendment-renewal-server.ts');
 const owner=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 const runner=read('scripts/enterprise-modular-offline-check.mjs');
 const originalWebhook=read('lib/enterprise-test-webhook-server.ts');
 assert.match(server,/enterpriseQaSeatAmendmentEvidenceReadEnabled\(env\)/);
 assert.match(server,/GARCILOGA_ENTERPRISE_QA_POST_AMENDMENT_RENEWAL_READ==='1'/);
 assert.match(server,/reviewOwnerDetail\(args\.quoteId\)/);
 assert.match(server,/readEnterpriseQaSeatAmendmentEvidence\(args\)/);
 assert.match(server,/\.from\('enterprise_modular_test_paid_terms'\)/);
 assert.match(server,/\.from\('enterprise_modular_qa_seat_change_requests'\)/);
 assert.match(server,/stripe\.subscriptions\.retrieve\(/);
 assert.match(server,/stripe\.invoices\.retrieve\(/);
 assert.match(server,/reviewQaPostAmendmentRenewal\(/);
 assert.match(owner,/enterpriseQaPostAmendmentRenewalReadEnabled\(\)/);
 assert.match(owner,/readEnterpriseQaPostAmendmentRenewal\(/);
 assert.match(owner,/Renovaci[oó]n anual despu[eé]s de ampliar licencias/);
 assert.match(runner,/enterprise-modular-qa-post-amendment-renewal\.test\.mjs/);
 assert.match(originalWebhook,/subscription\.items\.data\[0\]\?\.quantity!==intent\.seatCount/);
 const ledger=read('docs/commercial/sql/ENTERPRISE_QA_SEAT_POST_AMENDMENT_RENEWAL_LEDGER_REVIEW_ONLY_20261105.sql');
 assert.match(ledger,/REVIEW ONLY/);
 assert.match(ledger,/enterprise_modular_qa_post_amendment_renewals/);
 assert.match(ledger,/REFERENCES\s+public\.enterprise_modular_qa_seat_amendment_invoices\(request_id\)/);
 assert.match(ledger,/REFERENCES\s+public\.enterprise_modular_qa_seat_amendment_invoices\(stripe_invoice_id\)/);
 assert.match(ledger,/QA_POST_AMENDMENT_RENEWAL_ORIGIN_MISMATCH/);
 assert.match(ledger,/QA_POST_AMENDMENT_RENEWAL_PERIOD_REPLAY/);
 assert.match(ledger,/CHECK\(subtotal_cents=annual_unit_cents\*seat_count\)/);
 assert.match(ledger,/BEFORE INSERT OR UPDATE OR DELETE/);
 assert.match(ledger,/ENABLE ROW LEVEL SECURITY/);
 assert.match(ledger,/GRANT SELECT,INSERT ON public\.enterprise_modular_qa_post_amendment_renewals/);
 assert.doesNotMatch(ledger,/organization_module_entitlements|stripe\.subscriptions\.update|refunds\.create/i);
 assert.doesNotMatch(server,/stripe\.subscriptions\.update\(|stripe\.invoices\.pay\(|\.insert\(|\.upsert\(|organization_module_entitlements/);
});

test('a valid immutable signed QA renewal receipt is observed, never provisioned',()=>{
 const receipt={
  eventId:'evt_AnnualRenewal8',invoiceId:annual.invoiceId,
  subscriptionId:original.subscriptionId,
  amendmentRequestId:original.amendmentRequestId,
  organizationId:original.organizationId,quoteId:original.quoteId,
  quoteRevision:original.quoteRevision,seatCount:original.updatedSeats,
  periodEndEpochMs:renewedEnd,totalCents:annual.totalCents,
  livemode:false,evidenceKind:'renewal_after_amendment_paid_test'
 };
 const r=review({
  provider:{...provider,currentPeriodEndEpochMs:renewedEnd},
  latestInvoice:annual,signedRenewalReceipt:receipt,
  nowEpochMs:originalEnd+100000
 });
 assert.equal(r.state,'paid_renewal_recorded_test');
 assert.deepEqual(r.blockers,[]);
 assert.equal(r.lastPaidInvoiceId,undefined);
 for(const key of ['mayRecordRenewal','grantsEntitlements',
  'updatesSubscription','changesLegacyContracts'])
  assert.equal(r[key],false);
 for(const invalid of [
  {invoiceId:original.amendmentInvoiceId},
  {organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6049'},
  {seatCount:5},{periodEndEpochMs:originalEnd},
  {totalCents:annual.totalCents-1},{livemode:true},
  {evidenceKind:'paid_test'}
 ]){
  const denied=review({
   provider:{...provider,currentPeriodEndEpochMs:renewedEnd},
   latestInvoice:annual,signedRenewalReceipt:{...receipt,...invalid}
  });
  assert.equal(denied.state,'conflicting_evidence',JSON.stringify(invalid));
  assert.ok(denied.blockers.includes('QA_RENEWAL_SIGNED_LEDGER_CONFLICT'));
 }
});
test('signed renewal owner view is gated by QA schema and bound to the same company',()=>{
 const service=read('lib/enterprise-qa-post-amendment-renewal-server.ts');
 const view=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 assert.match(service,/GARCILOGA_ENTERPRISE_QA_POST_AMENDMENT_RENEWAL_SCHEMA_VERIFIED==='1'/);
 assert.match(service,/\.from\('enterprise_modular_qa_post_amendment_renewals'\)/);
 assert.match(service,/\.eq\('organization_id',args\.organizationId\)/);
 assert.match(service,/signedRenewalReceipt/);
 assert.match(view,/paid_renewal_recorded_test/);
 assert.match(view,/QA_RENEWAL_SIGNED_LEDGER_CONFLICT/);
});
