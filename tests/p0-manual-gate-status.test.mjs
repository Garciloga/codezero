import test from 'node:test';
import assert from 'node:assert/strict';
import {manualGateStatus} from '../lib/p0/manual-gate-status.mjs';
test('all green offline checks still exit BLOCKED when external certification remains',()=>{
 const q=manualGateStatus([{status:'PASS'},{status:'PASS'}],['Disposable PostgreSQL','Android QA']);
 assert.equal(q.exitCode,2);
 assert.deepEqual(q.summary,{pass:2,fail:0,blocked:0,pendingExternal:2});
 assert.equal(q.arrivalEligible,false);
});
test('a failed safety check dominates other blockages with exit code 1',()=>{
 const q=manualGateStatus([{status:'FAIL'},{status:'BLOCKED'},{status:'PASS'}],['Stripe Test']);
 assert.equal(q.exitCode,1);
 assert.equal(q.arrivalEligible,false);
});
test('even a fully green fixture cannot mark deployment eligible',()=>{
 const q=manualGateStatus([{status:'PASS'}],[]);
 assert.equal(q.exitCode,0);
 assert.equal(q.arrivalEligible,false);
});
test('malformed status evidence is not interpreted as PASS',()=>{
 for(const [rows,pending] of [
  [[{status:'success'}],[]],[[{status:'PASS'}],[null]],[null,[]],[[{}],[]]
 ])assert.throws(()=>manualGateStatus(rows,pending),/INVALID_P0_GATE_EVIDENCE/);
});
