import test from 'node:test';
import assert from 'node:assert/strict';
import {completeStaffScope, editableStaffOnPage} from '../lib/internal-staff-scope.mjs';

const staff = [{user_id:'a',active:true},{user_id:'b',active:false},{user_id:'c',active:true}];
const profiles = [{id:'a',role:'learner'},{id:'b',role:'admin'},{id:'c',role:'owner'}];

test('exact matching roster accepted regardless of profile sort order',()=>{
  assert.equal(completeStaffScope(staff,profiles),true);
  assert.equal(completeStaffScope(staff,[...profiles].reverse()),true);
});
test('missing profile blocks all controls',()=>{
  assert.equal(completeStaffScope(staff,profiles.slice(0,2)),false);
  assert.deepEqual(editableStaffOnPage(staff,profiles.slice(0,2)),[]);
});
test('extra unrelated profile cannot replace an expected identity',()=>{
  const wrong=[profiles[0],profiles[1],{id:'other',role:'learner'}];
  assert.equal(wrong.length,staff.length);
  assert.equal(completeStaffScope(staff,wrong),false);
  assert.deepEqual(editableStaffOnPage(staff,wrong),[]);
});
test('duplicate IDs on either side fail closed',()=>{
  assert.equal(completeStaffScope([...staff.slice(0,2),staff[0]],profiles),false);
  assert.equal(completeStaffScope(staff,[profiles[0],profiles[1],profiles[1]]),false);
});
test('malformed inputs fail closed and never expose editable staff',()=>{
  for(const invalid of [null,undefined,{},[{user_id:''}], [{user_id:'a'},{user_id:null}]])
    assert.equal(completeStaffScope(invalid,profiles),false);
  assert.equal(completeStaffScope([{user_id:'a'}],[null]),false);
});
test('active staff excludes global owner and inactive collaborators',()=>{
  assert.deepEqual(editableStaffOnPage(staff,profiles).map(s=>s.user_id),['a']);
});
test('empty scopes are valid but contain no writable users',()=>{
  assert.equal(completeStaffScope([],[]),true);
  assert.deepEqual(editableStaffOnPage([],[]),[]);
});

test('rejects missing roles and deleted profiles', () => {
  assert.equal(completeStaffScope(staff,profiles.map((p,i)=>i===0?{id:p.id,role:''}:p)),false);
  assert.equal(completeStaffScope(staff,profiles.map((p,i)=>i===0?{id:p.id,role:null}:p)),false);
  assert.equal(completeStaffScope(staff,profiles.map((p,i)=>i===0?{...p,deleted_at:'2026-10-19T00:00:00Z'}:p)),false);
});
test('rejects malformed active status', () => {
  assert.equal(completeStaffScope([{user_id:'a',active:'true'}],[{id:'a',role:'learner'}]),false);
});
