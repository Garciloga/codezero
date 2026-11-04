import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const has=(text,value)=>assert.ok(text.includes(value),'Missing: '+value);

test('Stripe checkout is TEST-only and never uses Live keys',()=>{
 const checkout=read('app/api/talent/on-demand/payments/checkout/route.ts');
 const webhook=read('app/api/talent/on-demand/payments/webhook/route.ts');
 for(const code of [checkout,webhook]){
  has(code,"VERCEL_ENV!=='production'");
  has(code,"TALENT_OD_STRIPE_TEST_ENABLED==='1'");
  has(code,'testStripe()');
  assert.ok(!code.includes('sk_live')&&!code.includes('liveStripe('));
 }
 for(const s of ["mode:'payment'","automatic_tax:{enabled:true}",
  "request.data.status==='payment_pending'","request.data.status==='hired'",
  'quote_hash!==quote.data.quote_hash',"invoice_status!=='review'",
  'checkout.stripe.com'])has(checkout,s);
});

test('signed webhook verifies currency, subtotal, Stripe taxes and checkout identity',()=>{
 const code=read('app/api/talent/on-demand/payments/webhook/route.ts');
 for(const s of ['stripe.webhooks.constructEvent(payload,signature,secret)',
  'event.livemode',"session.payment_status!=='paid'",
  "session.automatic_tax?.status!=='complete'",
  'session.amount_subtotal','session.total_details?.amount_tax',
  'session.amount_total','payment.data.stripe_checkout_id!==session.id',
  'talent_od_commit_test_payment_v2'])has(code,s);
});

test('database atomically unlocks paid service with amount and tax integrity',()=>{
 const base=read('supabase/migrations/20261104113000_talent_ondemand_stripe_test_payments.sql');
 const tax=read('supabase/migrations/20261104122000_talent_od_stripe_tax_snapshot.sql');
 for(const s of ['talent_od_commit_test_payment_v1','for update','row_payment.stripe_checkout_id is distinct from p_session',
  "row_payment.status<>'checkout_open'","r.status<>'payment_pending'",
  "status='accepted'",'revoke all on public.talent_od_payments from public,anon,authenticated'])
  has(base,s);
 for(const s of ['talent_od_commit_test_payment_v2','p_total<>p_subtotal+p_tax',
  'tax_cents=p_tax','total_cents=p_total','TALENT_OD_REPLAY_AMOUNT_MISMATCH',
  'revoke execute on function public.talent_od_commit_test_payment_v1'])
  has(tax,s);
});
