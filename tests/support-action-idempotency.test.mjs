import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareSupportReplay,SUPPORT_REPLAY_ACTIONS} from '../lib/support-action-idempotency.mjs';
const key='00000000-0000-4000-8000-000000000123';

test('customer replies trim content and retain the exact scoped UUID',()=>{
  assert.deepEqual(prepareSupportReplay('customer_reply',key,'  Updated reproduction steps  '),{
    action:'customer_reply',requestId:key,payload:{body:'Updated reproduction steps'}
  });
});
test('agent reply only accepts states supported by the lifecycle RPC',()=>{
  for(const status of ['waiting_user','in_progress']){
    assert.deepEqual(prepareSupportReplay('operator_reply',key,'Update',status).payload,{body:'Update',status});
  }
  for(const status of [undefined,'closed','resolved','open','urgent','']){
    assert.throws(()=>prepareSupportReplay('operator_reply',key,'Update',status),/INVALID_STATUS/);
  }
});
test('internal notes do not accept a ticket state',()=>{
  assert.deepEqual(prepareSupportReplay('operator_note',key,' Internal only ').payload,{body:'Internal only'});
  assert.throws(()=>prepareSupportReplay('operator_note',key,'Internal','closed'),/INVALID_STATUS/);
});
test('unknown action is rejected instead of crossing into other modules',()=>{
  assert.deepEqual(SUPPORT_REPLAY_ACTIONS,['customer_reply','operator_reply','operator_note']);
  for(const action of ['billing','identity','close','assign','resolve',null]){
    assert.throws(()=>prepareSupportReplay(action,key,'Some message'),/INVALID_ACTION/);
  }
});
test('request keys must be canonical UUID-shaped, not user-supplied paths',()=>{
  for(const requestId of ['',null,'../secrets',key+'/x','a'.repeat(36),'../../'+key]){
    assert.throws(()=>prepareSupportReplay('customer_reply',requestId,'Valid body'),/INVALID_REQUEST_ID/);
  }
});
test('body is mandatory, bounded, and must be a string',()=>{
  for(const body of ['', '    ','x'.repeat(8001),null,1,{},[]]){
    assert.throws(()=>prepareSupportReplay('customer_reply',key,body),/INVALID_BODY/);
  }
  assert.equal(prepareSupportReplay('customer_reply',key,'x'.repeat(8000)).payload.body.length,8000);
});
test('normalized request is immutable to prevent later state corruption',()=>{
  const replay=prepareSupportReplay('operator_reply',key,'Update','waiting_user');
  assert.equal(Object.isFrozen(replay),true);
  assert.equal(Object.isFrozen(replay.payload),true);
  assert.throws(()=>{replay.payload.body='tampered';},TypeError);
});
test('UUID normalization is case-insensitive but deterministic',()=>{
  const upper='ABCD1234-ABCD-4BCD-ABCD-ABCDEF123456';
  assert.equal(prepareSupportReplay('customer_reply',upper,'Valid body').requestId,upper.toLowerCase());
  assert.equal(prepareSupportReplay('customer_reply',upper,'Valid body').requestId,
    prepareSupportReplay('customer_reply',upper.toLowerCase(),'Valid body').requestId);
});
