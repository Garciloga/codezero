import test from 'node:test';
import assert from 'node:assert/strict';
import {decideStripeTestWebhookClaim} from '../lib/billing/webhook-claim-policy.ts';
const now='2026-10-16T12:00:00.000Z',id='evt_billing123';
const state=(status='processing',attempts=1,updatedAt='2026-10-16T11:59:00.000Z')=>({eventId:id,status,attempts,updatedAt});
test('unknown event needs a database-unique insert, not an early success',()=>{
 assert.deepEqual(decideStripeTestWebhookClaim(id,null,now),{kind:'claim_new',httpStatus:null,requiresUniqueInsert:true});
});
test('only previously processed event receives an ACK',()=>{
 assert.deepEqual(decideStripeTestWebhookClaim(id,state('processed'),now),{kind:'ack_processed',httpStatus:200});
});
test('duplicate actively processing event receives retryable 503, never HTTP 200',()=>{
 const r=decideStripeTestWebhookClaim(id,state(),now);assert.equal(r.kind,'retry_later');assert.equal(r.httpStatus,503);assert.equal(r.retryAfterSeconds,240);
});
test('expired processing lease needs compare-and-swap reclaim',()=>{
 const r=decideStripeTestWebhookClaim(id,state('processing',3,'2026-10-16T11:54:59.000Z'),now);
 assert.equal(r.kind,'reclaim');assert.equal(r.expectedAttempts,3);assert.equal(r.requiresCompareAndSwap,true);
});
test('failed event needs a compare-and-swap retry',()=>{
 const r=decideStripeTestWebhookClaim(id,state('failed',4),now);assert.equal(r.kind,'reclaim');assert.equal(r.expectedStatus,'failed');
});
test('invalid input event ID is refused',()=>{
 assert.equal(decideStripeTestWebhookClaim('evt_!',null,now).httpStatus,400);
});
test('mismatched state identity is never acknowledged',()=>{
 const r=decideStripeTestWebhookClaim(id,{...state('processed'),eventId:'evt_other123'},now);assert.equal(r.httpStatus,503);
});
test('future/stale invalid timestamps fail closed',()=>{
 const a=decideStripeTestWebhookClaim(id,state('processing',1,'2026-10-17T12:00:00.000Z'),now);
 assert.equal(a.httpStatus,503);assert.equal(a.requiresManualReview,true);
 assert.equal(decideStripeTestWebhookClaim(id,state('processing',1,'bad'),now).httpStatus,503);
});
test('attempt limit requires explicit review and not automatic reprocessing',()=>{
 const r=decideStripeTestWebhookClaim(id,state('failed',20),now);assert.equal(r.kind,'retry_later');assert.equal(r.requiresManualReview,true);
});
test('unknown current time or attempts never result in ACK',()=>{
 assert.equal(decideStripeTestWebhookClaim(id,state('processing',NaN),now).httpStatus,503);
 assert.equal(decideStripeTestWebhookClaim(id,state('processing'),'not-a-date').httpStatus,503);
});
