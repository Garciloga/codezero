import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareSupportReviewAction,SUPPORT_REVIEW_OBSERVATIONS} from '../lib/support-evidence-review-action.mjs';
const key='00000000-0000-4000-8000-000000000001';
const valid={scanId:'42',requestId:key,observation:'linked_observed',note:''};

test('normalizes a scoped, append-only review observation',()=>{
  const result=prepareSupportReviewAction({...valid,note:'  investigated  '});
  assert.deepEqual(result,{scanId:42,requestId:key,observation:'linked_observed',note:'investigated'});
  assert.equal(Object.isFrozen(result),true);
});
test('requires a positive safe decimal scan ID and rejects alternate number formats',()=>{
  for (const scanId of [null,0,1,'0','-1','1e3','1.2','01','Infinity','9007199254740992',' 1 ']) {
    assert.throws(()=>prepareSupportReviewAction({...valid,scanId}),/INVALID_REVIEW_SCAN/);
  }
});
test('requires a UUID-shaped idempotency key',()=>{
  for (const requestId of [null,'','../../etc','a'.repeat(36),key+'/extra']) {
    assert.throws(()=>prepareSupportReviewAction({...valid,requestId}),/INVALID_REVIEW_REQUEST_ID/);
  }
  assert.equal(prepareSupportReviewAction({...valid,requestId:key.toUpperCase()}).requestId,key);
});
test('does not expose action types for file deletion or other modules',()=>{
  assert.equal(SUPPORT_REVIEW_OBSERVATIONS.length,5);
  for (const observation of ['delete','approve_deletion','billing','restore','safe_to_delete',null]) {
    assert.throws(()=>prepareSupportReviewAction({...valid,observation}),/INVALID_REVIEW_OBSERVATION/);
  }
});
test('requires meaningful staff notes for uncertain or dismissed observations',()=>{
  for (const observation of ['needs_followup','storage_unverified','dismissed']) {
    assert.throws(()=>prepareSupportReviewAction({...valid,observation,note:''}),/INVALID_REVIEW_NOTE/);
    assert.equal(prepareSupportReviewAction({...valid,observation,note:'Manual investigation'}).note,'Manual investigation');
  }
});
test('limits notes and strips whitespace without executing text',()=>{
  assert.equal(prepareSupportReviewAction({...valid,note:'x'.repeat(800)}).note.length,800);
  assert.throws(()=>prepareSupportReviewAction({...valid,note:'x'.repeat(801)}),/INVALID_REVIEW_NOTE/);
  assert.equal(prepareSupportReviewAction({...valid,note:'<script>foo</script>'}).note,'<script>foo</script>');
});
test('rejects binary and embedded control characters in staff notes',()=>{
  for (const note of [null,123,'bad\u0000file','bad\u0001sequence','bad\u007fvalue']) {
    assert.throws(()=>prepareSupportReviewAction({...valid,note}),/INVALID_REVIEW_NOTE/);
  }
});
test('never returns a deletion flag, storage path, user ID or credentials',()=>{
  const result=prepareSupportReviewAction(valid);
  for (const field of ['deletionEnabled','storagePath','ownerId','email','credential']) {
    assert.equal(Object.hasOwn(result,field),false);
  }
});
