import test from 'node:test';
import assert from 'node:assert/strict';
import {scopedPositionEvidence} from '../lib/p0/position-evidence.mjs';

const user='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const org='33333333-3333-4333-8333-333333333333';
const otherOrg='44444444-4444-4444-8444-444444444444';
const scope={userId:user,organizationId:org,positionKey:'account_manager'};
const items=[
 {position:'account_manager',key:'am-lesson-1'},
 {position:'account_manager',key:'am-exam-1'},
 {position:'customer_success',key:'cs-lesson-1'},
 {position:'common',key:'common-diagnostic'}
];
test('shows only role-specific results from same account and active company',()=>{
 const records=[
  {id:'own',user_id:user,organization_id:org,activity_key:'am-lesson-1'},
  {id:'ownExam',user_id:user,organization_id:org,activity_key:'am-exam-1'},
  {id:'foreignUser',user_id:other,organization_id:org,activity_key:'am-lesson-1'},
  {id:'foreignOrg',user_id:user,organization_id:otherOrg,activity_key:'am-lesson-1'},
  {id:'oldRole',user_id:user,organization_id:org,activity_key:'cs-lesson-1'},
  {id:'common',user_id:user,organization_id:org,activity_key:'common-diagnostic'},
  {id:'unscoped',user_id:user,organization_id:null,activity_key:'am-lesson-1'}
 ];
 assert.deepEqual(scopedPositionEvidence({scope,items,evidence:records}).map(r=>r.id),['own','ownExam']);
});
test('fails closed for invalid identity, blank position, malformed arrays',()=>{
 assert.throws(()=>scopedPositionEvidence({scope:null,items,evidence:[]}));
 assert.throws(()=>scopedPositionEvidence({scope:{...scope,organizationId:'invalid'},items,evidence:[]}));
 assert.throws(()=>scopedPositionEvidence({scope:{...scope,positionKey:'../../root'},items,evidence:[]}));
 assert.throws(()=>scopedPositionEvidence({scope,items:null,evidence:[]}));
 assert.throws(()=>scopedPositionEvidence({scope,items,evidence:null}));
});
test('no implicit access when position has no activities or evidence is empty',()=>{
 assert.deepEqual(scopedPositionEvidence({scope:{...scope,positionKey:'project_manager'},items,evidence:[{user_id:user,organization_id:org,activity_key:'am-lesson-1'}]}),[]);
 assert.deepEqual(scopedPositionEvidence({scope,items,evidence:[]}),[]);
});
