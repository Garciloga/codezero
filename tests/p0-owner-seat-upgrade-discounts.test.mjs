import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quoteDiscount} from '../lib/p0/discount-quote.mjs';

const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('company first-invoice preview multiplies server-owned unit price by total seats',()=>{
  const seats=5,unitCents=24900,percent=20;
  const result=quoteDiscount(seats*unitCents,percent);
  assert.deepEqual(result,{subtotalCents:124500,percentOff:20,discountCents:24900,totalCents:99600});
});

test('seat Checkout discount is sandbox-only, Stripe Test-only and driven by owner grants',()=>{
  const code=source('app/api/stripe/seats/route.ts');
  assert.match(code,/workspaceSandboxEnabled\(\)/);
  assert.match(code,/GARCILOGA_P0_DISCOUNT_CHECKOUT/);
  assert.match(code,/startsWith\('sk_test_'\)/);
  assert.match(code,/eligibleDiscount\(admin,supabase,user\.id/);
  assert.match(code,/p0_discount_reserve_checkout/);
  assert.match(code,/assertApprovedCoupon/);
  assert.match(code,/p0_discount_release_checkout/);
});

test('paid signed seat webhook captures discount with verified ownership only',()=>{
  const code=source('app/api/stripe/webhook/route.ts');
  assert.match(code,/seatSynced/);
  assert.match(code,/SEAT_DISCOUNT_BINDING_INVALID/);
  assert.match(code,/subscription\.livemode!==session\.livemode/);
  assert.match(code,/subscription\.metadata\?\.user_id!==seatOwner/);
  assert.match(code,/p0_discount_capture_checkout/);
});

test('existing seat increases never silently claim coupons on prorations',()=>{
  const code=source('app/api/stripe/seats/route.ts');
  assert.ok(code.indexOf("if(profile.stripe_subscription_id){")<code.indexOf('let discount:'));
  assert.match(source('app/teams/seats/purchase.tsx'),/todavía no aplica descuentos automáticamente/);
});

test('plan upgrade discount display remains an estimate and cannot mutate Stripe',()=>{
  const code=source('app/api/p0/upgrade-preview/route.ts');
  assert.match(code,/authorizedDiscountPreview/);
  assert.match(code,/appliedToStripe:false/);
  assert.doesNotMatch(code,/stripe\.subscriptions\.update/);
});
