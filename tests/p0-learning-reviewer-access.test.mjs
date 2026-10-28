import test from 'node:test';
import assert from 'node:assert/strict';
import {learningReviewerAccess} from '../lib/p0/learning-reviewer-access.mjs';
const actor='11111111-1111-4111-8111-111111111111';
const org='22222222-2222-4222-8222-222222222222';
const base={user_id:actor,organization_id:org,role:'learner',active:true};
const access=(role='student',membership=base,organizationId=org)=>learningReviewerAccess({
 platformRole:role,userId:actor,organizationId,membership
});
test('company learner cannot access any review dashboard even when member',()=>{
 assert.equal(access().allowed,false);
 assert.equal(access('student',base,null).allowed,false);
});
test('verified company managers can review only inside their selected organization',()=>{
 for(const role of ['owner','admin','manager','supervisor']){
  assert.deepEqual(access('student',{...base,role}),{allowed:true,scope:org});
 }
 assert.equal(access('student',{...base,role:'manager'},null).allowed,false);
});
test('cross-organization and inactive memberships cannot open reviews',()=>{
 for(const m of [null,{...base,role:'manager',active:false},
  {...base,role:'manager',organization_id:actor},
  {...base,role:'manager',user_id:org}]){
  assert.equal(access('student',m).allowed,false);
 }
 assert.equal(access('student',{...base,role:'manager'},'broken').allowed,false);
});
test('platform administrators retain explicitly privileged global review',()=>{
 for(const role of ['owner','admin']){
  assert.deepEqual(access(role,null,null),{allowed:true,scope:null});
  assert.deepEqual(access(role,null,org),{allowed:true,scope:org});
 }
 assert.equal(access('student',null,null).allowed,false);
 assert.equal(learningReviewerAccess({platformRole:'owner',organizationId:null,membership:null,userId:'spoof'}).allowed,false);
});
