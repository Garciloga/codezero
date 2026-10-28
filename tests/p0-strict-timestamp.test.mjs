import test from 'node:test';
import assert from 'node:assert/strict';
import {isExplicitTimestamp} from '../lib/p0/strict-timestamp.mjs';
import {parseDiscountAuthoringInput} from '../lib/p0/discount-authoring.mjs';
import {selectCheckoutDiscount} from '../lib/p0/commercial-policy.mjs';
const id='11111111-1111-4111-8111-111111111111';
const grant={requestId:id,scope:'user',userId:id,plan:'pro',percentOff:20,couponId:'coupon_20',
 startsAt:'2026-10-27T21:00:00Z',expiresAt:'2026-11-27T21:00:00Z'};
const checkCtx={userId:id,organizationIds:[],plan:'pro',at:'2026-10-27T21:00:00Z'};
const eligible={id,scope:'user',target_user_id:id,organization_id:null,plan_name:'pro',percent_off:20,
 stripe_coupon_id:'coupon_20',starts_at:'2026-10-27T21:00:00Z',expires_at:'2026-11-27T21:00:00Z',active:true,redemptions:0};
test('accepts explicit Z, offset and PostgreSQL microsecond timestamps',()=>{
 for(const date of ['2026-10-27T21:00:00Z','2026-10-27T21:00:00.123Z',
  '2026-10-27T21:00:00.123456+00:00','2026-10-27T21:00:00+05:30',
  '2026-10-27T21:00:00-06:00'])assert.equal(isExplicitTimestamp(date),true,date);
});
test('rejects timezone-less, impossible and overflowing wall clock timestamps',()=>{
 for(const date of ['2026-10-27T21:00:00','2026-10-27T21:00:00.000',
  '2026-02-30T00:00:00Z','2026-10-27T24:00:00Z','2026-13-27T00:00:00Z',
  '2026-10-27T21:00:00+25:00','2026-10-27T21:00:00.1234567890Z',null])
   assert.equal(isExplicitTimestamp(date),false,String(date));
});
test('discount authoring rejects timezone-less dates',()=>{
 assert.throws(()=>parseDiscountAuthoringInput({...grant,startsAt:'2026-10-27T21:00:00'},grant.startsAt),/INVALID_DATE/);
 assert.throws(()=>parseDiscountAuthoringInput({...grant,expiresAt:'2026-11-27T21:00:00'},grant.startsAt),/INVALID_DATE/);
 assert.equal(parseDiscountAuthoringInput(grant,grant.startsAt).percentOff,20);
});
test('checkout discount preview refuses ambiguous or impossible clock',()=>{
 assert.throws(()=>selectCheckoutDiscount([eligible],{...checkCtx,at:'2026-10-27T21:00:00'}),/INVALID_CHECKOUT_CONTEXT/);
 assert.throws(()=>selectCheckoutDiscount([{...eligible,starts_at:'2026-02-30T00:00:00Z'}],checkCtx),/INVALID_DISCOUNT_WINDOW/);
 assert.ok(selectCheckoutDiscount([eligible],checkCtx));
});
