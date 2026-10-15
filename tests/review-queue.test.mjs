import test from 'node:test';import assert from 'node:assert/strict';
import {buildReviewQueue,reviewQueueState,reviewQueueFilter} from '../lib/review-queue.ts';
const row=(id,state='pending',createdAt='2026-10-15T12:00:00Z')=>({id,state,createdAt});
test('default queue shows only actionable unreviewed submissions, oldest first',()=>{
 const rows=[row('new','pending','2026-10-15T13:00:00Z'),row('done','reviewed'),row('old','pending','2026-10-14T12:00:00Z'),row('future','waiting'),row('fix','changes')];
 const q=buildReviewQueue(rows,undefined);assert.deepEqual(q.rows.map(x=>x.id),['old','new']);assert.deepEqual(q.counts,{pending:2,reviewed:1,changes:1,waiting:1,all:5});assert.equal(rows[0].id,'new');
});
test('same timestamps use a deterministic ID order and unknown dates go last',()=>{
 const q=buildReviewQueue([row('b'),row('missing','pending','invalid'),row('a')],'pending');assert.deepEqual(q.rows.map(x=>x.id),['a','b','missing']);
});
test('each filter keeps its meaning; all also shows steps waiting for another reviewer',()=>{
 const rows=[row('a'),row('b','reviewed'),row('c','changes'),row('d','waiting')];for(const filter of ['pending','reviewed','changes'])assert.ok(buildReviewQueue(rows,filter).rows.every(x=>x.state===filter));assert.equal(buildReviewQueue(rows,'all').rows.length,4);
});
test('invalid or repeated query parameters cannot become a filter',()=>{
 for(const v of [null,{},['pending'],'constructor','__proto__','https://outside.test',''])assert.equal(reviewQueueFilter(v),'pending');for(const v of ['pending','reviewed','changes','all'])assert.equal(reviewQueueFilter(v),v);
});
test('saved vote or complete flow leaves the actionable queue without implying whole-flow approval',()=>{
 assert.equal(reviewQueueState({canReview:true,hasReview:true,runState:'pending'}),'reviewed');assert.equal(reviewQueueState({canReview:false,hasReview:false,runState:'approved'}),'reviewed');assert.equal(reviewQueueState({canReview:true,hasReview:false,runState:'pending'}),'pending');
});
test('requested changes stay distinct even when the reviewer already voted',()=>{
 assert.equal(reviewQueueState({canReview:true,hasReview:true,runState:'changes_requested'}),'changes');assert.equal(reviewQueueState({canReview:false,hasReview:false,runState:'pending'}),'waiting');
});
test('legacy reviewed work remains available in the explicit reviewed/all views',()=>{
 assert.equal(reviewQueueState({canReview:true,hasReview:true}),'reviewed');assert.equal(reviewQueueState({canReview:true,hasReview:false}),'pending');assert.equal(buildReviewQueue([],'pending').counts.all,0);
});
