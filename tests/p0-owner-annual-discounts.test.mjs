import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assertCheckoutCoupon} from '../lib/p0/checkout-coupon-guard.mjs';
const src=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const price={id:'price_annual',product:'prod_pro',livemode:true,active:true,billing_scheme:'per_unit',recurring:{interval:'year',interval_count:1,usage_type:'licensed'}};
const coupon={id:'owner_annual',livemode:true,valid:true,percent_off:20,duration:'once',applies_to:{products:['prod_pro']},times_redeemed:0,max_redemptions:1};
const discount={couponId:'owner_annual',percentOff:20};
test('annual coupon only matches year-priced product and Live stripe',()=>{
 const p={discount,coupon,price,live:true,interval:'year',nowSeconds:1800000000};
 assert.equal(assertCheckoutCoupon(p).couponId,'owner_annual');
 assert.throws(()=>assertCheckoutCoupon({...p,interval:'month'}));
 assert.throws(()=>assertCheckoutCoupon({...p,coupon:{...coupon,livemode:false}}));
 assert.throws(()=>assertCheckoutCoupon({...p,coupon:{...coupon,applies_to:{products:['prod_other']}}}));
 assert.throws(()=>assertCheckoutCoupon({...p,coupon:{...coupon,duration:'repeating'}}));
 assert.throws(()=>assertCheckoutCoupon({...p,coupon:{...coupon,times_redeemed:1}}));
});
test('annual grants are separate from monthly and only owner can issue a user grant',()=>{
 const migration=src('supabase/migrations/20261030160000_owner_annual_discounts.sql');
 assert.match(migration,/p0_discount_grant_create_annual/);
 assert.match(migration,/p_scope is distinct from 'user'/);
 assert.match(migration,/p_max is distinct from 1/);
 assert.match(migration,/p0_discount_reserve_annual_checkout/);
 assert.match(migration,/g.billing_interval=new.billing_interval/);
 assert.match(migration,/g.target_user_id is distinct from p_actor/);
 const eligible=src('lib/p0/discount-eligibility-server.ts');
 assert.match(eligible,/\.eq\('billing_interval',interval\)/);
 const admin=src('app/api/admin/p0-discounts/route.ts');
 assert.match(admin,/requireOwner\(user.id\)/);
 assert.match(admin,/ANNUAL_ACCOUNT_ONLY/);
 assert.match(admin,/p0_discount_grant_create_annual/);
});
test('annual checkout requires owner and separate Live switch; uses paid session capture',()=>{
 const route=src('app/api/stripe/checkout/route.ts');
 assert.match(route,/GARCILOGA_P0_DISCOUNT_ANNUAL/);
 assert.match(route,/p0_discount_reserve_annual_checkout/);
 assert.match(route,/eligibleDiscount\(createAdminSupabase\(\), supabase, user.id, plan as PaidPlan,'first_purchase',interval\)/);
 assert.match(route,/assertCheckoutCoupon/);
 const webhook=src('app/api/stripe/webhook/route.ts');
 assert.match(webhook,/p0_discount_capture_checkout/);
 assert.match(webhook,/session.payment_status === 'paid'/);
});
test('customer quote obtains actual annual Stripe amount and no monthly seat borrowing',()=>{
 const quote=src('app/api/p0/discount-preview/route.ts');
 assert.match(quote,/new Stripe\(process.env.STRIPE_SECRET_KEY!\).prices.retrieve\(annualId\)/);
 assert.match(quote,/interval==='year'&&seats!==1/);
 assert.match(quote,/monthlyAmount\(plan,'mxn'\)\*12/);
 assert.match(quote,/eligibleDiscount\(createAdminSupabase\(\),supabase,user.id,plan,'first_purchase',interval/);
});
