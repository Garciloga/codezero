import test from 'node:test';
import assert from 'node:assert/strict';
import { assessP0Integration, P0_GATE_IDS } from '../lib/detroid/p0-integration-gates.ts';

const sha = 'a'.repeat(40);
const now = new Date('2026-10-27T22:00:00Z');
const row = (gate, patch={}) => ({
  gate, status:'PASS', revision:sha, report:'docs/detroid/QA-20261027.md',
  checkedAt:'2026-10-27T21:00:00Z', environment:'qa', ...patch,
});
const full = () => P0_GATE_IDS.map(gate=>row(gate));
const assess = list => assessP0Integration(sha,list,now);

test('empty results and missing gates never mean 100% readiness',()=>{
  const result = assess([]); assert.equal(result.readyForReview,false);
  assert.equal(result.passed,0); assert.equal(result.total,10);
  assert.equal(result.gates.every(g=>g.reason==='MISSING'),true);
});
test('all ten pinned, recent, attributable PASS gates are review candidates only',()=>{
  const result = assess(full()); assert.equal(result.readyForReview,true);
  assert.equal(result.passed,10); assert.equal(result.invalidInput,false);
});
test('any actual FAIL, NOT_RUN or BLOCKED prevents review',()=>{
  for(const status of ['FAIL','NOT_RUN','BLOCKED']){
    const result = assess(full().map((r,i)=>i===3?{...r,status}:r));
    assert.equal(result.readyForReview,false);
    assert.equal(result.gates[3].status,status);
  }
});
test('mismatched SHA cannot borrow historical QA evidence',()=>{
  const result = assess(full().map((r,i)=>i===1?{...r,revision:'b'.repeat(40)}:r));
  assert.equal(result.readyForReview,false);
  assert.equal(result.gates[1].reason,'REVISION_MISMATCH');
});
test('duplicate gate claims are rejected, including identical duplicates',()=>{
  const result = assess([...full(),row('next_build')]);
  assert.equal(result.readyForReview,false);assert.equal(result.invalidInput,true);
  assert.equal(result.gates[2].reason,'DUPLICATED');
});
test('unexpected gates or malformed rows fail closed even when ten pass',()=>{
  for(const extra of [{gate:'invented',status:'PASS'},null,42]){
    const result=assess([...full(),extra]);
    assert.equal(result.readyForReview,false);assert.equal(result.invalidInput,true);
  }
});
test('a missing report or untrusted environment cannot be a pass',()=>{
  for(const patch of [{report:' '},{environment:'production'},{checkedAt:'2026-10-27'}]){
    const result=assess(full().map((r,i)=>i===0?{...r,...patch}:r));
    assert.equal(result.readyForReview,false);assert.equal(result.gates[0].reason,'INVALID');
  }
});
test('future-dated or expired evidence is not counted',()=>{
  for(const patch of [{checkedAt:'2026-10-28T10:00:00Z'},{checkedAt:'2026-10-01T10:00:00Z'}]){
    const result=assess(full().map((r,i)=>i===0?{...r,...patch}:r));
    assert.equal(result.readyForReview,false);
    assert.equal(result.gates[0].status,'BLOCKED');
  }
});
test('invalid candidate SHA and clock fail closed',()=>{
  const badRevision=assessP0Integration('bad',full(),now);
  assert.equal(badRevision.readyForReview,false);assert.equal(badRevision.invalidInput,true);
  const badClock=assessP0Integration(sha,full(),new Date(NaN));
  assert.equal(badClock.readyForReview,false);assert.equal(badClock.invalidInput,true);
});
test('order does not matter and input rows stay unchanged',()=>{
  const rows=full(),before=structuredClone(rows);
  assert.deepEqual(assess([...rows].reverse()).gates,assess(rows).gates);
  assert.deepEqual(rows,before);
});
