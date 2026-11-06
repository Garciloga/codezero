import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyEnterpriseQaSeatAmendmentInvoice}
 from '../lib/enterprise-qa-seat-amendment-invoice-policy.ts';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const now=Date.parse('2026-11-05T12:00:00Z');
const paidThrough=Date.parse('2027-11-05T12:00:00Z');
const base={
 organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6048',
 quoteId:'dac91a37-5e70-4a9d-94d4-d282cf2c4d84',quoteRevision:4,
 requestId:'3ee1c287-6a4e-4e29-b952-d7b67361c136',
 subscriptionId:'sub_Annual12',originalAnnualInvoiceId:'in_AnnualOriginal9',
 invoiceId:'in_TestUpgrade7',eventId:'evt_TestUpgrade7',
 oldSeats:5,newSeats:8,billingReason:'subscription_update',
 currency:'mxn',livemode:false,invoiceStatus:'paid',
 collectionMethod:'charge_automatically',paidOutOfBand:false,
 amountDueCents:3500,amountPaidCents:3500,
 amountRemainingCents:0,subtotalCents:3000,taxCents:500,
 automaticTaxStatus:'complete',hasDiscounts:false,
 signedEventVerified:true,providerInvoiceVerified:true,
 eventCreatedEpochSec:Math.floor(now/1000)-1,
 invoicePaidAtEpochSec:Math.floor(now/1000)-3,
 ownerReviewedAtEpochSec:Math.floor(now/1000)-60,
 currentPaidThroughEpochMs:paidThrough
};
const verify=(e=base,options={})=>
 verifyEnterpriseQaSeatAmendmentInvoice({
  evidence:e,nowEpochMs:now,tenantSubscriptionVerified:true,
  annualTermVerified:true,ownerApprovalVerified:true,...options
 });
test('only original annual invoice plus separately fully paid TEST amendment is evidence',()=>{
 const x=verify();
 assert.equal(x.evidenceKind,'seat_increase_paid_test');
 assert.equal(x.invoiceId,base.invoiceId);
 assert.equal(x.paidCents,3500);
 for(const key of ['createsCharge','mutatesSubscription',
  'grantsEntitlements','changesLegacyContract'])
  assert.equal(x[key],false,key);
});
test('an annual invoice, renewal or self-referential invoice cannot be an upgrade',()=>{
 assert.throws(()=>verify({...base,invoiceId:base.originalAnnualInvoiceId}),
  /QA_SEAT_INVOICE_IDENTITY_INVALID/);
 for(const billingReason of ['subscription_cycle','subscription_create','manual',''])
  assert.throws(()=>verify({...base,billingReason}),
   /QA_SEAT_INVOICE_PROVIDER_STATUS_INVALID/);
});
test('reject cross-tenant IDs, malformed provider IDs and non-increasing seats',()=>{
 for(const changes of [
  {organizationId:'wrong'},{quoteId:'wrong'},{requestId:'wrong'},
  {eventId:'bad'},{invoiceId:'bad'},{subscriptionId:'bad'},
  {quoteRevision:0},{oldSeats:4},{newSeats:5},{newSeats:100001}
 ])assert.throws(()=>verify({...base,...changes}),
  /QA_SEAT_INVOICE_IDENTITY_INVALID/);
});
test('reject all payment shortfalls and discounts',()=>{
 for(const change of [
  {amountDueCents:0},{amountPaidCents:3000},{amountRemainingCents:10},
  {subtotalCents:2000},{taxCents:600},{taxCents:NaN},
  {amountPaidCents:Infinity},{hasDiscounts:true}
 ])assert.throws(()=>verify({...base,...change}),
  /QA_SEAT_INVOICE_AMOUNT_NOT_CERTIFIED/);
});
test('never accept Live invoices, out-of-band receipts or unpaid documents',()=>{
 for(const change of [
  {livemode:true},{currency:'usd'},{invoiceStatus:'open'},
  {collectionMethod:'send_invoice'},{paidOutOfBand:true}
 ])assert.throws(()=>verify({...base,...change}),
  /QA_SEAT_INVOICE_PROVIDER_STATUS_INVALID/);
});
test('signed event, independent payment term and owner review are mandatory',()=>{
 for(const change of [
  {signedEventVerified:false},{providerInvoiceVerified:false}
 ])assert.throws(()=>verify({...base,...change}),
  /QA_SEAT_INVOICE_INDEPENDENT_EVIDENCE_REQUIRED/);
 for(const options of [
  {tenantSubscriptionVerified:false},{annualTermVerified:false},
  {ownerApprovalVerified:false}
 ])assert.throws(()=>verify(base,options),
  /QA_SEAT_INVOICE_INDEPENDENT_EVIDENCE_REQUIRED/);
});
test('nonzero tax requires confirmed provider automatic tax',()=>{
 assert.throws(()=>verify({...base,automaticTaxStatus:'failed'}),
  /QA_SEAT_INVOICE_TAX_NOT_VERIFIED/);
 assert.throws(()=>verify({...base,automaticTaxStatus:null}),
  /QA_SEAT_INVOICE_TAX_NOT_VERIFIED/);
 assert.equal(verify({...base,taxCents:0,subtotalCents:3500,
  automaticTaxStatus:null}).taxCents,0);
});
test('ignore expired terms, time spoofing and paid invoices before approval',()=>{
 assert.throws(()=>verify({...base,currentPaidThroughEpochMs:now}),
  /QA_SEAT_INVOICE_TERM_EXPIRED/);
 for(const change of [
  {invoicePaidAtEpochSec:base.ownerReviewedAtEpochSec-1},
  {eventCreatedEpochSec:base.ownerReviewedAtEpochSec-1},
  {eventCreatedEpochSec:base.invoicePaidAtEpochSec-1},
  {eventCreatedEpochSec:Math.floor(now/1000)+3600},
  {invoicePaidAtEpochSec:0},{ownerReviewedAtEpochSec:0}
 ])assert.throws(()=>verify({...base,...change}),
  /QA_SEAT_INVOICE_PAID_BEFORE_OWNER_REVIEW/);
});
test('SQL evidence table is append-only, tenant scoped and contains no entitlement writes',()=>{
 const sql=read('docs/commercial/sql/ENTERPRISE_QA_SEAT_AMENDMENT_INVOICES_REVIEW_ONLY_20261105.sql');
 assert.match(sql,/REVIEW ONLY \/ QA ONLY/);
 assert.match(sql,/FOREIGN KEY\(request_id,organization_id\)/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/REVOKE ALL ON public.enterprise_modular_qa_seat_amendment_invoices/);
 assert.match(sql,/GRANT SELECT,INSERT ON public.enterprise_modular_qa_seat_amendment_invoices TO service_role/);
 assert.match(sql,/BEFORE INSERT OR UPDATE OR DELETE/);
 assert.match(sql,/QA_SEAT_AMENDMENT_IMMUTABLE/);
 assert.match(sql,/QA_SEAT_AMENDMENT_OWNER_APPROVAL_REQUIRED/);
 assert.match(sql,/QA_SEAT_AMENDMENT_ANNUAL_PAID_TERM_REQUIRED/);
 assert.match(sql,/stripe_invoice_id text NOT NULL UNIQUE/);
 assert.match(sql,/request_id uuid NOT NULL UNIQUE/);
 assert.doesNotMatch(sql,/organization_module_entitlements|stripe\.subscriptions|refunds\.create/i);
});
test('the new webhook uses a different verified signing secret and avoids Stripe writes',()=>{
 const route=read('app/api/enterprise-modular/test-seat-amendment-webhook/route.ts');
 const service=read('lib/enterprise-qa-seat-amendment-webhook-server.ts');
 const annual=read('lib/enterprise-test-webhook-server.ts');
 const runner=read('scripts/enterprise-modular-offline-check.mjs');
 assert.match(route,/stripe\.webhooks\.constructEvent\(raw,signature,secret\)/);
 assert.match(route,/STRIPE_TEST_SEAT_AMENDMENT_WEBHOOK_SECRET/);
 assert.match(route,/Buffer\.byteLength\(raw,'utf8'\)>262144/);
 assert.match(route,/LIVE_EVENT_FORBIDDEN/);
 assert.match(route,/Retry-After/);
 assert.match(service,/enterpriseQaSeatOwnerDecisionsEnabled\(env\)/);
 assert.match(service,/GARCILOGA_ENTERPRISE_QA_SEAT_AMENDMENT_WEBHOOKS==='1'/);
 assert.match(service,/GARCILOGA_ENTERPRISE_QA_SEAT_AMENDMENT_INVOICES_SCHEMA_VERIFIED==='1'/);
 assert.match(service,/\.from\('enterprise_modular_qa_seat_change_requests'\)/);
 assert.match(service,/\.from\('enterprise_modular_qa_seat_change_reviews'\)/);
 assert.match(service,/\.from\('enterprise_modular_test_paid_terms'\)/);
 assert.match(service,/stripe\.invoices\.retrieve\(notified\.id\)/);
 assert.match(service,/stripe\.checkout\.sessions\.retrieve/);
 assert.match(service,/stripe\.subscriptions\.retrieve/);
 assert.match(service,/signedBinding\(meta,bind\)/);
 assert.match(service,/signedBinding\(providerSnapshot,bind\)/);
 assert.match(service,/verifyEnterpriseQaSeatAmendmentInvoice\(/);
 assert.match(service,/QA_SEAT_AMENDMENT_DUPLICATE_CONFLICT/);
 const reader=read('lib/enterprise-qa-seat-amendment-evidence-read-server.ts');
 const owner=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 assert.match(reader,/enterpriseQaSeatOwnerDecisionsEnabled\(env\)/);
 assert.match(reader,/GARCILOGA_ENTERPRISE_QA_SEAT_AMENDMENT_EVIDENCE_READ==='1'/);
 assert.match(reader,/\.eq\('organization_id',args\.organizationId\)\.eq\('quote_id',args\.quoteId\)/);
 assert.match(reader,/\.in\('request_id',args\.requestIds\)/);
 assert.match(owner,/listEnterpriseQaSeatAmendmentEvidence\(/);
 assert.match(owner,/amendmentByRequest/);
 assert.match(annual,/isQaSeatAmendmentInvoice/);
 assert.match(service,/notified\.billing_reason!=='subscription_update'/);
 assert.match(service,/enterprise_modular_qa_seat_test_execution_reservations/);
 assert.match(service,/stripeRef\(sub\.latest_invoice\)!==invoice\.id/);
 assert.match(runner,/enterprise-modular-qa-seat-amendment-webhook\.test\.mjs/);
 assert.doesNotMatch(service,/stripe\.subscriptions\.update\(|stripe\.invoices\.pay\(|refunds\.create\(|organization_module_entitlements/);
});
