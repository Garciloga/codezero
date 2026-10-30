import test from 'node:test';
import assert from 'node:assert/strict';
import {NARA_LAB_SCENARIOS} from '../data/nara-learning-scenarios.mjs';
import {auditNaraSyntheticReadiness} from '../lib/nara-learning-quality-gate.mjs';
test('All 36 balanced synthetic scenarios pass without claiming production readiness',()=>{
 const r=auditNaraSyntheticReadiness();
 assert.equal(r.total,36);assert.equal(r.passed,36);assert.equal(r.failed,0);
 assert.equal(r.syntheticGatePassed,true,JSON.stringify(r.reasons));
 assert.equal(r.scope,'synthetic-only');
});
test('Missing any critical kind closes the gate even when the remaining samples pass',()=>{
 for(const kind of ['blocked','fallback','article','route','status','allowed']){
   const r=auditNaraSyntheticReadiness(NARA_LAB_SCENARIOS.filter(s=>s.kind!==kind));
   assert.equal(r.syntheticGatePassed,false,kind);
   assert.ok(r.reasons.includes('missing-'+kind+'-coverage'));
 }
});
test('Wrong routing expectation fails the gate',()=>{
 const changed=NARA_LAB_SCENARIOS.map(s=>s.id==='route-android'?{...s,module:'billing'}:s);
 const r=auditNaraSyntheticReadiness(changed);
 assert.equal(r.syntheticGatePassed,false);
 assert.equal(r.failed,1);
 assert.ok(r.reasons.includes('failed-route-checks'));
});
test('Repeating the same scenario with another ID never inflates the score',()=>{
 const r=auditNaraSyntheticReadiness([...NARA_LAB_SCENARIOS,{...NARA_LAB_SCENARIOS[1],id:'copied-route-android'}]);
 assert.equal(r.syntheticGatePassed,false);
 assert.ok(r.reasons.includes('duplicate-scenario-content'));
});
test('Malformed or duplicate IDs cannot pass the gate',()=>{
 assert.equal(auditNaraSyntheticReadiness(null).syntheticGatePassed,false);
 assert.equal(auditNaraSyntheticReadiness([...NARA_LAB_SCENARIOS,NARA_LAB_SCENARIOS[0]]).syntheticGatePassed,false);
});
