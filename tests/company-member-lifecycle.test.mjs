import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCompanyMemberLifecycle as parse,companyMemberLifecycleError as classify} from '../lib/company-member-lifecycle.ts';
const org='00000000-0000-4000-8000-000000000001',user='00000000-0000-4000-8000-000000000002',manager='00000000-0000-4000-8000-000000000003';
const make=(action='offboard')=>{const f=new FormData();for(const [k,v] of Object.entries({organization_id:org,user_id:user,action,reason:'  Administrative change  ',manager_id:manager}))f.set(k,v);return f;};
for(const action of ['offboard','reactivate']){
 test(`${action} parses canonical text fields`,()=>assert.deepEqual(parse(make(action)),{organizationId:org,targetId:user,action,reason:'Administrative change',managerId:manager}));
 for(const field of ['organization_id','user_id','action','reason','manager_id']){
  test(`${action} duplicate ${field} rejected`,()=>{const f=make(action);f.append(field,'injected');assert.equal(parse(f),null);});
  test(`${action} file ${field} rejected`,()=>{const f=make(action);f.set(field,new Blob(['bad']),'file.txt');assert.equal(parse(f),null);});
 }
}
test('unknown and privilege fields reject',()=>{for(const key of ['role','active','can_brand','p_actor','organizationId']){const f=make();f.set(key,'owner');assert.equal(parse(f),null);}});
test('invalid and self manager reject',()=>{for(const value of ['invalid',user]){const f=make();f.set('manager_id',value);assert.equal(parse(f),null);}});
test('absent or blank manager is nullable',()=>{const f=make();f.delete('manager_id');assert.equal(parse(f).managerId,null);f.set('manager_id','');assert.equal(parse(f).managerId,null);});
test('reason boundaries and control characters',()=>{for(const reason of ['','  ','ab','x'.repeat(501),'bad\u0000reason','bad\nreason']){const f=make();f.set('reason',reason);assert.equal(parse(f),null);}for(const reason of ['abc','x'.repeat(500)]){const f=make();f.set('reason',reason);assert.equal(parse(f).reason,reason);}});
test('required fields and unknown actions reject',()=>{for(const key of ['organization_id','user_id','action','reason']){const f=make();f.delete(key);assert.equal(parse(f),null);}for(const action of ['delete','owner','OFFBOARD','toString'])assert.equal(parse(make(action)),null);});
for(const message of ['FORBIDDEN','OWNER_ONLY'])test(`${message} is forbidden`,()=>assert.equal(classify(message).status,403));
for(const message of ['LAST_ACTIVE_OWNER','REPLACEMENT_MANAGER_REQUIRED','INVALID_MANAGER','HIERARCHY_CYCLE','NO_ACTIVE_CONTRACT','CONTRACT_SEAT_CAPACITY_EXCEEDED','MEMBER_PROFILE_INACTIVE','MEMBER_STATE_CONFLICT'])test(`${message} is a safe conflict`,()=>assert.deepEqual(classify(message),{status:409,code:message}));
test('unknown database messages never leak',()=>assert.deepEqual(classify('password=secret internal SQL details'),{status:503,code:'MEMBER_UPDATE_UNAVAILABLE'}));
