import test from 'node:test';
import assert from 'node:assert/strict';
import {assignedPositionAccess,positionLockEnabled} from '../lib/p0/assigned-position-access.mjs';
const user='11111111-1111-4111-8111-111111111111';
const org='22222222-2222-4222-8222-222222222222';
const membership={user_id:user,organization_id:org,active:true,learning_position_key:'account_manager'};
const context={organizationId:org,userId:user,membership};
test('position lock is disabled by default and in production regardless of flags',()=>{
 assert.equal(positionLockEnabled({}),false);
 assert.equal(positionLockEnabled({CODEZERO_ENVIRONMENT:'production',GARCILOGA_P0_POSITION_LOCK:'1'}),false);
 assert.equal(positionLockEnabled({CODEZERO_ENVIRONMENT:'sandbox',VERCEL_ENV:'production',GARCILOGA_P0_POSITION_LOCK:'1'}),false);
 assert.equal(positionLockEnabled({CODEZERO_ENVIRONMENT:'sandbox',VERCEL_ENV:'preview',GARCILOGA_P0_POSITION_LOCK:'1'}),true);
});
test('assigned team role alone is permitted',()=>{
 assert.deepEqual(assignedPositionAccess({...context,positionKey:'account_manager'}),{authorized:true,positionKey:'account_manager'});
 assert.deepEqual(assignedPositionAccess({...context,positionKey:'customer_success'}),{authorized:false,positionKey:'account_manager'});
});
test('revoked or foreign membership cannot authorize',()=>{
 for(const corrupted of [{...membership,active:false},{...membership,user_id:org},{...membership,organization_id:user},{...membership,learning_position_key:null},null]){
  assert.equal(assignedPositionAccess({...context,membership:corrupted,positionKey:'account_manager'}).authorized,false);
 }
});
test('invalid identifiers and malformed position reject access',()=>{
 assert.equal(assignedPositionAccess({...context,userId:'invalid',positionKey:'account_manager'}).authorized,false);
 assert.equal(assignedPositionAccess({...context,membership:{...membership,learning_position_key:'../../admin'},positionKey:'../../admin'}).authorized,false);
});
