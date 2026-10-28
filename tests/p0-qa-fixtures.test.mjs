import test from 'node:test';
import assert from 'node:assert/strict';
import {qaGrantWindow} from '../scripts/p0-qa-fixtures.mjs';

test('QA grant has a valid current window, not a hardcoded future year',()=>{
 const now=Date.parse('2026-10-28T00:00:00.000Z');
 const fixture=qaGrantWindow(now);
 assert.equal(fixture.startsAt,'2026-10-27T23:59:00.000Z');
 assert.equal(fixture.endsAt,'2026-11-27T00:00:00.000Z');
 assert.ok(Date.parse(fixture.startsAt)<now);
 assert.ok(Date.parse(fixture.endsAt)>now);
});
test('fixture stays valid when calendar year changes',()=>{
 for(const year of [2027,2030,2035]){
  const now=Date.parse(year+'-06-01T00:00:00Z');
  const w=qaGrantWindow(now);
  assert.ok(Date.parse(w.startsAt)<now);
  assert.ok(Date.parse(w.endsAt)>now);
 }
});
test('invalid or overflowing clocks fail closed',()=>{
 for(const value of [NaN,Infinity,Number.MAX_SAFE_INTEGER,'2026-10-28',null])
  assert.throws(()=>qaGrantWindow(value));
});
