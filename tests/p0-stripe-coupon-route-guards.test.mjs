import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app/api/admin/p0-discounts/route.ts',import.meta.url),'utf8');
test('owner discount grant checks Stripe Test product eligibility before atomic database creation',()=>{
 const start=source.indexOf('assertTestCouponForPlan({');
 const db=source.indexOf("admin.rpc('p0_discount_grant_create'");
 assert.ok(start>0&&db>start,'validate the coupon/plan before grant RPC');
 assert.match(source,/stripe\.prices\.retrieve\(planPriceId\)/);
 assert.match(source,/stripe\.coupons\.retrieve\(input\.couponId\)/);
 assert.match(source,/monthlyAmount\(input\.plan,price\.currency/);
});
test('discount creation is sandbox-only, owner-guarded and test-key-only',()=>{
 assert.match(source,/workspaceSandboxEnabled\(\)/);
 assert.match(source,/requireOwner\(user\.id\)/);
 assert.match(source,/couponKey\?\.startsWith\('sk_test_'\)/);
 assert.match(source,/trustedWorkspaceMutation\(req\)/);
 assert.doesNotMatch(source,/stripe\.checkout\.sessions\.create|stripe\.subscriptions\.update/);
});
test('coupon mismatches do not persist an active grant',()=>{
 const mismatch=source.indexOf("return reject('COUPON_MISMATCH',409)");
 const rpc=source.indexOf("admin.rpc('p0_discount_grant_create'");
 assert.ok(mismatch>0&&rpc>mismatch);
 assert.match(source,/STRIPE_TEST_PRICE_UNCONFIGURED/);
 assert.match(source,/PLAN_PRICE_MISMATCH/);
});
