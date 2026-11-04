import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('Stripe On Demand is Test-only, blocked in production and never reads live key',()=>{
 const checkout=read('app/api/talent/on-demand/payments/checkout/route.ts');
 const webhook=read('app/api/talent/on-demand/payments/webhook/route.ts');
 for(const source of [checkout,webhook]){
  assert.match(source,/VERCEL_ENV!=='production'/);
  assert.match(source,/TALENT_OD_STRIPE_TEST_ENABLED==='1'/);
  assert.match(source,/testStripe\(\)/);
  assert.doesNotMatch(source,/STRIPE_SECRET_KEY|sk_live|liveStripe\(/);
 }
 assert.match(checkout,/mode:'payment'/);
 assert.match(checkout,/automatic_tax:\{enabled:true\}/);
 assert.match(checkout,/client_reference_id:requestId/);
 assert.match(checkout,/status==='payment_pending'/);
 assert.match(checkout,/status==='hired'/);
 assert.match(checkout,/signed_quote_required|SIGNED_QUOTE_REQUIRED/);
 assert.match(checkout,/quote_hash!==quote.data.quote_hash/);
 assert.match(checkout,/invoice_status!=='review'/);
 assert.match(checkout,/checkout\.stripe\.com/);
});

test('webhook authenticates Stripe payload and checks amount, currency and session identity',()=>{
 const source=read('app/api/talent/on-demand/payments/webhook/route.ts');
 assert.match(source,/stripe\.webhooks\.constructEvent\(payload,signature,secret\)/);
 assert.match(source,/event\.livemode/);
 assert.match(source,/session\.payment_status!=='paid'/);
 assert.match(source,/session\.automatic_tax\?\.status!=='complete'/);
 assert.match(source,/session\.amount_subtotal/);
 assert.match(source,/payment\.data\.stripe_checkout_id!==session\.id/);
 assert.match(source,/talent_od_commit_test_payment_v1/);
 assert.doesNotMatch(source,/checkout\.session\.completed.*(?:process\.env\.STRIPE_SECRET_KEY|sk_live)/s);
});

test('atomic financial ledger does not unlock features without signed payment',()=>{
 const ddl=read('supabase/migrations/20261104113000_talent_ondemand_stripe_test_payments.sql');
 assert.match(ddl,/talent_od_commit_test_payment_v1/);
 assert.match(ddl,/for update/);
 assert.match(ddl,/p_subtotal/);
 assert.match(ddl,/row_payment\.stripe_checkout_id is distinct from p_session/);
 assert.match(ddl,/row_payment\.status<>'checkout_open'/);
 assert.match(ddl,/row_payment\.quote_hash/);
 assert.match(ddl,/status='payment_pending'/);
 assert.match(ddl,/status='accepted'/);
 assert.match(ddl,/revoke all on public\.talent_od_payments from public,anon,authenticated/);
 assert.match(ddl,/grant execute on function public\.talent_od_commit_test_payment_v1/);
});
