import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quoteDiscount} from '../lib/p0/discount-quote.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('quote is integer cents with half-up rounding and keeps the public subtotal',()=>{
 assert.deepEqual({...quoteDiscount(24900,15)},{subtotalCents:24900,percentOff:15,discountCents:3735,totalCents:21165});
 assert.deepEqual({...quoteDiscount(69900,80)},{subtotalCents:69900,percentOff:80,discountCents:55920,totalCents:13980});
 assert.equal(quoteDiscount(1270,5).discountCents,64);
 assert.equal(quoteDiscount(24900,null).totalCents,24900);
 for(const bad of [0,3,85,12,7.5])assert.throws(()=>quoteDiscount(24900,bad));
 assert.throws(()=>quoteDiscount(-1,10));assert.throws(()=>quoteDiscount(1.5,10));
});
test('checkout never trusts browser amounts and reserves before Stripe',()=>{
 const s=read('app/api/stripe/checkout/route.ts');
 assert.doesNotMatch(s,/payload\.(percent|amount|coupon|discount)/i);
 assert.match(s,/startsWith\('sk_test_'\)/);
 assert.match(s,/GARCILOGA_P0_DISCOUNT_CHECKOUT === '1'/);
 const coupon=s.indexOf('assertCheckoutCoupon('),reserve=s.indexOf("'p0_discount_reserve_checkout'"),create=s.indexOf('stripe.checkout.sessions.create(');
 assert.ok(coupon>0&&reserve>coupon&&create>reserve);
 assert.match(s,/idempotencyKey: 'p0-discount-checkout:'/);
 assert.match(s,/p0_discount_release_checkout/);
});
test('redemption is captured only from the verified paid webhook path',()=>{
 const s=read('app/api/stripe/webhook/route.ts');
 // Checkout discounts are captured in two branches (seat orders and plan purchases). Each capture must sit
 // under a branch whose nearest preceding payment-status condition requires 'paid'.
 const captures=[...s.matchAll(/p0_discount_capture_checkout/g)].map(m=>m.index);
 assert.ok(captures.length>=1);
 for(const at of captures){
  const conditions=[...s.slice(0,at).matchAll(/session\.payment_status\s*===\s*(['"])(\w+)\1/g)];
  assert.ok(conditions.length,'capture without a payment check');
  assert.equal(conditions.at(-1)[2],'paid','nearest payment check before capture at '+at);
 }
});
test('migration is incremental, service-role only and single-use',()=>{
 const s=read('supabase/migrations/20261030120000_p0_commercial_discounts.sql');
 assert.match(s,/create table if not exists public\.p0_discount_grants/);
 assert.doesNotMatch(s,/drop table|truncate|delete from/i);
 assert.match(s,/p0_discount_reservations_single_use_uidx[\s\S]*where status='captured'/);
 for(const f of ['p0_discount_grant_create','p0_discount_grant_revoke','p0_discount_reserve_checkout','p0_discount_release_checkout','p0_discount_capture_checkout'])
  assert.match(s,new RegExp(`revoke all on function public\\.${f}[\\s\\S]*?from public, anon, authenticated`));
});
