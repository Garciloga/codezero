import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app/api/admin/p0-discounts/route.ts',import.meta.url),'utf8');
// The grant RPC is chosen per discount kind (#319 proration, #320 annual); every path goes through this call.
const grantRpc=()=>source.indexOf('admin.rpc(grantFunction');
test('owner discount grant checks the Stripe price and coupon before atomic database creation',()=>{
 const rpc=grantRpc();
 assert.ok(rpc>0,'single grant RPC call site');
 for(const check of ['assertTestCouponForPlan({','stripe.prices.retrieve(planPriceId)']){
  const at=source.indexOf(check);assert.ok(at>0&&at<rpc,check+' runs before the grant RPC');
 }
 assert.match(source,/stripe\.coupons\.retrieve\(couponId\)/,'test mode verifies the existing coupon');
 assert.match(source,/monthlyAmount\(input\.plan,price\.currency/);
 assert.match(source,/grantFunction=interval==='year'\?'p0_discount_grant_create_annual'\s*:purpose==='first_purchase'\?'p0_discount_grant_create':'p0_discount_grant_create_purpose'/);
});
test('discount creation is owner-guarded, origin-checked and the Stripe key must match the environment',()=>{
 assert.match(source,/workspaceSandboxEnabled\(\)\?'test':workspaceProductionEnabled\(\)\?'live':null/);
 assert.match(source,/requireOwner\(user\.id\)/);
 assert.match(source,/key\?\.startsWith\(mode==='test'\?'sk_test_':'sk_live_'\)/);
 assert.match(source,/GARCILOGA_STRIPE_TEST_SECRET_KEY/);
 assert.match(source,/trustedWorkspaceMutation\(req\)/);
 assert.doesNotMatch(source,/stripe\.checkout\.sessions\.create|stripe\.subscriptions\.update/);
});
test('live coupons are created server-side: once, limited to the plan product, idempotent and only after the recipient check',()=>{
 const recipient=source.indexOf("return reject('INVALID_RECIPIENT',409)");
 const create=source.indexOf('stripe.coupons.create({');
 assert.ok(recipient>0&&create>recipient,'recipient verified before any live Stripe write');
 assert.match(source,/duration:'once'/);
 assert.match(source,/applies_to:\{products:\[product\]\}/);
 assert.match(source,/idempotencyKey:'garciloga-p0-grant-coupon-'\+input\.requestId/);
 assert.match(source,/price\.livemode!==\(mode==='live'\)/);
});
test('coupon or price mismatches do not persist an active grant',()=>{
 const failed=source.indexOf("catch{return reject('COUPON_VERIFICATION_FAILED',503);}");
 const rpc=grantRpc();
 assert.ok(failed>0&&rpc>failed,'verification failure returns before the grant RPC');
 assert.match(source,/STRIPE_PRICE_UNCONFIGURED/);
 assert.match(source,/PLAN_PRICE_MISMATCH/);
});
