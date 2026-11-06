import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('docs/commercial/sql/ENTERPRISE_TEST_PAID_TERMS_QA_ONLY_20261105.sql');
const service=read('lib/enterprise-test-paid-term-server.ts');
const webhook=read('lib/enterprise-test-webhook-server.ts');
const smoke=read('docs/commercial/sql/ENTERPRISE_TEST_PAID_TERMS_SMOKE_ROLLBACK_20261105.sql');

test('paid annual TEST term has immutable receipt and owner-approved quote provenance',()=>{
 assert.match(sql,/CREATE TABLE IF NOT EXISTS public\.enterprise_modular_test_paid_terms/);
 assert.match(sql,/REFERENCES public\.enterprise_modular_test_payment_receipts\(stripe_event_id\)/);
 assert.match(sql,/FOREIGN KEY\(/);
 assert.match(sql,/enterprise_modular_test_checkout_intents/);
 assert.match(sql,/r\.stripe_event_type='invoice\.paid'/);
 assert.match(sql,/q\.state='owner_approved' AND q\.event_kind='approve'/);
 assert.match(sql,/TEST_PAID_TERM_EVENT_MISMATCH/);
 assert.match(sql,/TEST_PAID_TERM_QUOTE_NOT_APPROVED/);
 assert.match(sql,/TG_OP<>'INSERT'/);
 assert.match(sql,/TEST_PAID_TERM_APPEND_ONLY/);
 assert.match(sql,/CHECK\(verified_total_cents=annual_pretax_cents\+verified_tax_cents\)/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/REVOKE ALL ON public\.enterprise_modular_test_paid_terms FROM PUBLIC,anon,authenticated/);
});
test('paid TEST terms never create entitlements or charge production customers',()=>{
 assert.match(service,/import 'server-only'/);
 assert.match(service,/enterpriseStripeTestCheckoutEnabled\(env\)/);
 assert.match(service,/GARCILOGA_ENTERPRISE_STRIPE_TEST_WEBHOOKS==='1'/);
 assert.match(service,/GARCILOGA_ENTERPRISE_TEST_PAID_TERMS==='1'/);
 assert.match(service,/stripe_livemode:false/);
 assert.match(service,/TEST_PAID_TERM_DUPLICATE_MISMATCH/);
 assert.match(webhook,/await saveSignedReceipt\(receipt\)/);
 assert.match(webhook,/saveEnterpriseTestPaidTerm\(/);
 assert.match(webhook,/enterpriseTestPaidTermsEnabled\(\)/);
 assert.doesNotMatch(service,/STRIPE_SECRET_KEY\b|sk_live_|commercial_apply_stripe_item|organization_module_entitlements|organization_contracts|subscriptions\.update\(|refunds\.create\(/);
});
test('database smoke is synthetic only, tests tamper/duplicates and rolls back',()=>{
 assert.match(smoke,/BEGIN;/);
 assert.match(smoke,/ROLLBACK;/);
 assert.match(smoke,/TEST paid annual term joins approved quote and signed receipt/);
 assert.match(smoke,/TEST paid annual term is immutable/);
 assert.match(smoke,/unsigned or unrelated invoice cannot create paid term/);
 assert.match(smoke,/tampered invoice tax total rejected/);
});

test('verified owner sees only scoped QA annual term and tax evidence',()=>{
 const service=read('lib/enterprise-test-owner-evidence-server.ts');
 const page=read('app/admin/direccion/cotizaciones/[quoteId]/page.tsx');
 assert.match(service,/GARCILOGA_ENTERPRISE_TEST_PAID_TERMS_READ==='1'/);
 assert.match(service,/enterpriseOwnerTestEvidenceEnabled\(env\)/);
 assert.match(service,/reviewOwnerDetail\(quoteId\)/);
 assert.match(service,/detail\.quote\.organizationId!==organizationId/);
 assert.match(service,/enterprise_modular_test_paid_terms/);
 assert.match(service,/\.eq\('organization_id',organizationId\)\.eq\('quote_id',quoteId\)/);
 assert.match(page,/readEnterpriseOwnerTestPaidTerms\(quoteId,detail\.quote\.organizationId\)/);
 assert.match(page,/Períodos anuales y facturas pagadas · TEST/);
 assert.match(page,/amount\(term\.taxCents\)/);
 assert.doesNotMatch(service,/\.upsert\(|\.insert\(|\.update\(/);
});
