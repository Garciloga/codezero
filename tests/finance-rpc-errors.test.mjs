import test from 'node:test';
import assert from 'node:assert/strict';
import {financeRpcFailure} from '../lib/finance-rpc-errors.ts';
test('finance errors map actual idempotency conflicts to 409 without leaking details',async()=>{
 const r=financeRpcFailure({code:'23505',message:'private bank info'});
 assert.equal(r.status,409);
 assert.deepEqual(await r.json(),{error:'IDEMPOTENCY_CONFLICT'});
});
test('invalid financial operation maps to controlled rejection',async()=>{
 for(const code of ['22023','23514']){
  const r=financeRpcFailure({code});
  assert.equal(r.status,409);
  assert.deepEqual(await r.json(),{error:'FINANCE_OPERATION_REJECTED'});
 }
});
test('unexpected SQL, access or outage errors are not disguised as client conflicts',async()=>{
 for(const code of ['42501','PGRST202','08006','XX000','']){
  const r=financeRpcFailure({code});
  assert.equal(r.status,503);
  assert.deepEqual(await r.json(),{error:'FINANCE_SERVICE_UNAVAILABLE'});
 }
 assert.equal(financeRpcFailure(null),null);
});
