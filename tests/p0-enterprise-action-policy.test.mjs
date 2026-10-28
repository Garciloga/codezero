import test from 'node:test';
import assert from 'node:assert/strict';
import {legacyOrganizationAction} from '../lib/p0/enterprise-action-policy.mjs';
const actor='11111111-1111-4111-8111-111111111111';
const target='22222222-2222-4222-8222-222222222222';
const organization_id='33333333-3333-4333-8333-333333333333';
const base={organization_id,user_id:actor,active:true,role:'learner',learning_position_key:'account_manager'};
const request=(action,membership=base,targetId=null)=>({action,actorId:actor,targetId,membership});
test('a company learner cannot submit legacy practice or issue a diploma',()=>{
 for(const action of ['submit','diploma']){
  assert.deepEqual(legacyOrganizationAction(request(action)),{allowed:false,reason:'POSITION_ROUTE_ONLY'});
 }
});
test('company learner cannot assign a different position, including for a colleague',()=>{
 assert.deepEqual(legacyOrganizationAction(request('position',base,target)),{allowed:false,reason:'MANAGER_REQUIRED'});
 assert.deepEqual(legacyOrganizationAction(request('position',base,actor)),{allowed:false,reason:'SELF_ASSIGNMENT_FORBIDDEN'});
});
test('authorized managers may assign other members but never themselves',()=>{
 for(const role of ['owner','admin','manager','supervisor']){
  const membership={...base,role};
  assert.deepEqual(legacyOrganizationAction(request('position',membership,target)),{allowed:true,reason:'MANAGER_ASSIGNMENT_REQUIRES_RPC'});
  assert.deepEqual(legacyOrganizationAction(request('position',membership,actor)),{allowed:false,reason:'SELF_ASSIGNMENT_FORBIDDEN'});
 }
});
test('invalid or inactive membership fails closed',()=>{
 for(const membership of [null,{...base,active:false},{...base,user_id:target},{...base,organization_id:'broken'}])
  assert.deepEqual(legacyOrganizationAction(request('position',membership,target)),{allowed:false,reason:'MEMBERSHIP_REQUIRED'});
});
test('company-wide profile and assignments require manager before invoking legacy RPC',()=>{
 for(const action of ['profile','weekly_assign','reinforce']){
  assert.deepEqual(legacyOrganizationAction(request(action,base,target)),{
   allowed:false,reason:'MANAGER_REQUIRED'
  });
  for(const role of ['owner','admin','manager','supervisor']){
   assert.deepEqual(legacyOrganizationAction(request(action,{...base,role},target)),{
    allowed:true,reason:'MANAGER_ACTION_REQUIRES_RPC'
   });
  }
 }
});
test('unrecognized company action fails closed instead of deferring to service role',()=>{
 assert.deepEqual(legacyOrganizationAction(request('unexpected',{...base,role:'owner'},target)),{
  allowed:false,reason:'UNSUPPORTED_COMPANY_ACTION'
 });
});
