import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('signed webhook claims event before capture and finishes only after capture',()=>{
 const s=read('app/api/stripe/webhook/route.ts');
 for(const marker of ['constructEvent(body, signature, webhookSecret)','stripe_claim_webhook_event',
  'await captureStripeBalanceEvidence(','finance_record_stripe_balance','stripe_finish_webhook_event'])
  assert.ok(s.includes(marker),marker);
 assert.ok(s.indexOf('stripe_claim_webhook_event')<s.indexOf('await captureStripeBalanceEvidence('));
 assert.ok(s.indexOf('await captureStripeBalanceEvidence(')<s.indexOf('stripe_finish_webhook_event'));
});
test('Stripe Test replay and financial linking runners are QA-only and dry-run by default',()=>{
 for(const p of ['scripts/stripe-test-backfill-qa.mjs','scripts/stripe-test-finance-links-qa.mjs']){
  const s=read(p);
  assert.ok(s.includes("startsWith('sk_test_')"));
  assert.ok(s.includes('lfbviwinvgcydgcpfezp.supabase.co'));
  assert.ok(s.includes("'--apply-qa'"));
  assert.ok(!s.includes('stripe.refunds.create'));
  assert.ok(!s.includes('stripe.charges.create'));
 }
});
