import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 enterpriseInvoiceSubscriptionSnapshot,isQaSeatAmendmentInvoice,
 qaSeatInvoiceMetadata
} from '../lib/enterprise-qa-seat-invoice-metadata.ts';
const source=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

const metadata={
 type:'enterprise_modular_test',
 seat_change_type:'enterprise_modular_test_seat_amendment',
 seat_change_request_id:'3ee1c287-6a4e-4e29-b952-d7b67361c136'
};
const immutableInvoice={
 billing_reason:'subscription_update',
 metadata:{type:'enterprise_modular_test_seat_amendment'},
 parent:{subscription_details:{metadata}}
};
test('invoice metadata comes from immutable subscription_details snapshot, not editable invoice metadata',()=>{
 assert.deepEqual(enterpriseInvoiceSubscriptionSnapshot(immutableInvoice),metadata);
 assert.equal(isQaSeatAmendmentInvoice(immutableInvoice),true);
 assert.equal(isQaSeatAmendmentInvoice({
  billing_reason:'subscription_update',
  metadata:{...metadata},parent:{subscription_details:{metadata:{type:'enterprise_modular_test'}}}
 }),false);
 assert.equal(isQaSeatAmendmentInvoice({metadata:{...metadata}}),false);
 assert.equal(isQaSeatAmendmentInvoice({billing_reason:'subscription_update',parent:{subscription_details:{metadata:{type:'other',...metadata,seat_change_type:'other'}}}}),false);
 assert.equal(isQaSeatAmendmentInvoice({...immutableInvoice,billing_reason:'subscription_cycle'}),false);
});
test('writer attaches only server-issued request identity to subscription metadata',()=>{
 const m=qaSeatInvoiceMetadata({
  organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6048',
  quoteId:'dac91a37-5e70-4a9d-94d4-d282cf2c4d84',
  quoteRevision:4,
  requestId:'3ee1c287-6a4e-4e29-b952-d7b67361c136',
  subscriptionId:'sub_TestAnnual9',newSeats:8,
  annualInvoiceId:'in_OriginalAnnual7'
 });
 assert.equal(m.seat_change_type,'enterprise_modular_test_seat_amendment');
 assert.equal(m.requested_seats,'8');
 assert.equal(m.original_annual_invoice_id,'in_OriginalAnnual7');
 assert.equal(Object.prototype.hasOwnProperty.call(m,'test_request_key'),false);
 assert.equal(Object.prototype.hasOwnProperty.call(m,'type'),false);
 for(const bad of [
  {requestId:'wrong'}, {organizationId:'wrong'}, {newSeats:5},
  {annualInvoiceId:'wrong'}, {subscriptionId:'wrong'}
 ])assert.throws(()=>qaSeatInvoiceMetadata({
  organizationId:'acf32d45-21be-4ad9-9a82-906d2d2d6048',
  quoteId:'dac91a37-5e70-4a9d-94d4-d282cf2c4d84',
  quoteRevision:4,requestId:'3ee1c287-6a4e-4e29-b952-d7b67361c136',
  subscriptionId:'sub_TestAnnual9',newSeats:8,
  annualInvoiceId:'in_OriginalAnnual7',...bad
 }),/QA_SEAT_INVOICE_METADATA_INVALID/);
});
test('the TEST writer is isolated, capped and requires a distinct confirmed founder action',()=>{
 const writer=source('lib/enterprise-qa-seat-test-execution-server.ts');
 const route=source('app/api/enterprise-modular/test-seat-execute/route.ts');
 const ctrl=source('app/admin/direccion/cotizaciones/enterprise-qa-seat-test-execution-controls.tsx');
 assert.match(writer,/GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_SCHEMA_VERIFIED==='1'/);
 assert.match(writer,/GARCILOGA_ENTERPRISE_QA_SEAT_TEST_EXECUTION_WRITES==='1'/);
 assert.match(writer,/STRIPE_TEST_SECRET_KEY/);
 assert.match(writer,/key\?\.startsWith\('sk_test_'\)/);
 assert.match(writer,/QA_SEAT_TEST_EXECUTION_AMOUNT_OVER_CAP/);
 assert.match(writer,/reviewEnterpriseQaSeatProrationPrice\(/);
 assert.match(writer,/approvedMaximumCents:estimate/);
 assert.match(writer,/p_expected_cents:settledPrice\.latestProviderAmountCents/);
 assert.match(writer,/reviewOwnerDetail\(args\.quoteId\)/);
 // Once a TEST annual term is paid, offer expiration must not stop an
 // upgrade months later; immutable paid-through and quote revision govern.
 assert.doesNotMatch(writer,/Date\.parse\(detail\.quote\.expiresAt\)/);
 assert.match(writer,/Date\.parse\(req\.current_paid_through\)<=Date\.now\(\)/);
 assert.match(writer,/decision\.review_kind!=='approve_for_qa_review'/);
 assert.match(writer,/req\.consent_by===args\.actorId/);
 assert.match(writer,/stripe\.invoices\.createPreview\(/);
 assert.match(writer,/stripe\.subscriptions\.update\(sub\.id/);
 assert.match(writer,/payment_behavior:'pending_if_incomplete'/);
 assert.match(writer,/proration_behavior:'always_invoice'/);
 assert.match(writer,/proration_date:nowSec/);
 assert.match(writer,/qaSeatInvoiceMetadata\(/);
 assert.match(writer,/\.rpc\('enterprise_qa_seat_test_execution_reserve'/);
 assert.match(writer,/reserved\.replayed/);
 assert.match(writer,/providerAttempted:false/);
 assert.match(writer,/idempotencyKey:'garciloga_qa_seat_test_'/);
 assert.doesNotMatch(writer,/sk_live_|grantsEntitlements:true|organization_module_entitlements/);
 assert.match(route,/trustedWorkspaceMutation\(req\)/);
 assert.match(route,/getServerUser\(\)/);
 assert.match(route,/I_AUTHORIZE_ONE_STRIPE_TEST_SEAT_INCREASE/);
 assert.match(route,/consumeRateLimit/);
 assert.match(ctrl,/type="checkbox"/);
 assert.match(ctrl,/I_AUTHORIZE_ONE_STRIPE_TEST_SEAT_INCREASE/);
});
test('SQL one-shot reservation is append-only, rejects repeat other requests and has founder-only verification',()=>{
 const sql=source('docs/commercial/sql/ENTERPRISE_QA_SEAT_TEST_EXECUTION_RESERVATIONS_REVIEW_ONLY_20261105.sql');
 const invoiceSql=source('docs/commercial/sql/ENTERPRISE_QA_SEAT_AMENDMENT_INVOICES_REVIEW_ONLY_20261105.sql');
 assert.match(sql,/QA-ONLY, REVIEW-ONLY DRAFT/);
 assert.match(sql,/stripe_subscription_id text NOT NULL UNIQUE/);
 assert.match(sql,/UNIQUE\(organization_id,operation_key\)/);
 assert.match(sql,/FOREIGN KEY\(request_id,organization_id\)/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/REVOKE ALL ON public.enterprise_modular_qa_seat_test_execution_reservations/);
 assert.match(sql,/GRANT SELECT,INSERT ON public.enterprise_modular_qa_seat_test_execution_reservations/);
 assert.match(sql,/QA_SEAT_TEST_EXECUTION_IMMUTABLE/);
 assert.match(sql,/QA_SEAT_TEST_EXECUTION_OWNER_REVIEW_REQUIRED/);
 const requests=source('docs/commercial/sql/ENTERPRISE_QA_SEAT_CHANGE_REQUESTS_REVIEW_ONLY_20261105.sql');
 assert.match(requests,/p_session IS NULL OR p_session !~/);
 assert.match(requests,/p_subscription IS NULL OR p_subscription !~/);
 assert.match(requests,/p_price IS NULL OR p_price !~/);
 assert.match(requests,/p_decision IS NULL OR/);
 assert.match(requests,/d.review_kind<>'reject'/);
 assert.equal((requests.match(/CREATE OR REPLACE FUNCTION public\.enterprise_qa_seat_change_decide/g)||[]).length,1);
 assert.equal((requests.match(/COMMIT;/g)||[]).length,1);
 assert.match(sql,/QA_SEAT_TEST_EXECUTION_SUBSCRIPTION_ALREADY_RESERVED/);
 assert.match(sql,/'mayCallStripe',false/);
 assert.match(sql,/'mayCallStripe',true/);
 assert.match(sql,/SECURITY INVOKER/);
 assert.match(invoiceSql,/QA_SEAT_AMENDMENT_EXECUTION_RESERVATION_REQUIRED/);
 assert.match(invoiceSql,/date_trunc\('second',x\.reserved_at\)<=NEW\.invoice_paid_at/);
 assert.doesNotMatch(sql,/UPDATE public\.organization_module_entitlements|INSERT INTO public\.organization_module_entitlements/);
});
test('owner UX is gate-controlled, separate from commercial review and does not auto-execute',()=>{
 const page=source('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 const regular=source('app/admin/direccion/cotizaciones/enterprise-qa-seat-owner-review-controls.tsx');
 assert.match(page,/enterpriseQaSeatTestExecutionEnabled\(\)/);
 assert.match(page,/item\.status==='approved_for_qa_review'/);
 assert.match(page,/item\.direction==='increase'/);
 assert.match(page,/<EnterpriseQaSeatTestExecutionControls/);
 const annual=source('lib/enterprise-test-webhook-server.ts');
 assert.match(annual,/event\.type==='invoice\.payment_failed'/);
 assert.match(annual,/billing_reason==='subscription_update'/);
 assert.match(regular,/I_CONFIRM_QA_REVIEW_NOT_BILLING/);
 assert.doesNotMatch(regular,/I_AUTHORIZE_ONE_STRIPE_TEST_SEAT_INCREASE/);
 const runner=source('scripts/enterprise-modular-offline-check.mjs');
 assert.match(runner,/enterprise-modular-qa-seat-test-execution\.test\.mjs/);
});
