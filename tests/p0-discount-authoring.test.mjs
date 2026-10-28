import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDiscountAuthoringInput} from '../lib/p0/discount-authoring.mjs';
const a='11111111-1111-4111-8111-111111111111';
const b='22222222-2222-4222-8222-222222222222';
const now='2026-10-27T21:00:00Z';
const grant={action:'create',requestId:a,scope:'user',userId:b,plan:'pro',percentOff:15,couponId:'coupon_15',startsAt:'2026-10-27T21:00:00Z',expiresAt:'2026-12-27T21:00:00Z',maxRedemptions:1};
test('owner grant builder only outputs whitelisted fields and normalizes nullable scopes',()=>{
 const p=parseDiscountAuthoringInput(grant,now);
 assert.equal(p.userId,b);assert.equal(p.organizationId,null);assert.equal(p.percentOff,15);
 assert.equal(Object.hasOwn(p,'created_by'),false);
 assert.equal(Object.hasOwn(p,'active'),false);
});
test('owner grant builder accepts teams, 80 percent and open-ended expiry',()=>{
 const p=parseDiscountAuthoringInput({...grant,scope:'team',userId:undefined,organizationId:b,percentOff:80,expiresAt:null,maxRedemptions:null},now);
 assert.equal(p.organizationId,b);assert.equal(p.userId,null);assert.equal(p.expiresAt,null);
});
test('authoring rejects unsupported values, spoofed target scopes and stale dates',()=>{
 for(const candidate of [
 {...grant,percentOff:3},{...grant,percentOff:85},{...grant,percentOff:10.5},
 {...grant,scope:'team',organizationId:b},{...grant,requestId:'bad'},
 {...grant,startsAt:'2026-09-01T00:00:00Z'},
 {...grant,expiresAt:'2026-10-27T20:00:00Z'},
 {...grant,scope:'user',organizationId:b},
 {...grant,couponId:'../../exploit'},
 {...grant,maxRedemptions:0}
 ])assert.throws(()=>parseDiscountAuthoringInput(candidate,now));
});

test('owner authoring requires complete canonical 36-character UUID for request and recipient',()=>{
 const valid=parseDiscountAuthoringInput(grant,now);
 assert.equal(valid.requestId,a);
 assert.equal(valid.userId,b);
 const truncated='11111111-1111-4111-111111111111';
 assert.throws(()=>parseDiscountAuthoringInput({...grant,requestId:truncated},now),/INVALID_REQUEST_ID/);
 assert.throws(()=>parseDiscountAuthoringInput({...grant,userId:truncated},now),/INVALID_RECIPIENT/);
});

test('owner cannot issue a discount whose allowed window has already ended',()=>{
 const start='2026-10-27T20:58:00Z',end='2026-10-27T20:59:00Z';
 assert.throws(()=>parseDiscountAuthoringInput({...grant,startsAt:start,expiresAt:end},now),
  /DISCOUNT_ALREADY_EXPIRED/);
 const future='2026-10-27T21:00:01Z';
 assert.equal(parseDiscountAuthoringInput({...grant,startsAt:start,expiresAt:future},now).expiresAt,future);
});
