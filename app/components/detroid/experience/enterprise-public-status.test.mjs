import test from 'node:test';
import assert from 'node:assert/strict';
import {publicEnterpriseView} from './enterprise-public.ts';

test('an absent or unsupported enterprise status is denied',()=>{
 for(const input of [undefined,null,{},[],{kind:undefined},
  {kind:'missing',snapshot:{organizationId:'SECRET'}}]){
  assert.deepEqual(publicEnterpriseView(input),{kind:'denied'});
 }
});
test('revocation and loading clear previous aggregate snapshots',()=>{
 for(const kind of ['loading','denied','error','empty','unavailable','insufficient']){
  const returned=publicEnterpriseView({kind,snapshot:{organizationId:'PRIVATE_ORG'}});
  assert.deepEqual(returned,{kind});
  assert.ok(!JSON.stringify(returned).includes('PRIVATE_ORG'));
 }
});
test('hostile status or snapshot getters fail closed without throwing',()=>{
 const a={get kind(){throw Error('unsafe status');}};
 const b={kind:'ready',source:'authorized_enterprise_aggregate_v1',
  get snapshot(){throw Error('unsafe readback');}};
 for(const input of [a,b]){
  assert.doesNotThrow(()=>assert.deepEqual(publicEnterpriseView(input),{kind:'denied'}));
 }
});
test('malformed ready data is denied and no source data escapes',()=>{
 const data={kind:'ready',source:'authorized_enterprise_aggregate_v1',
  snapshot:{organizationId:'SECRET',privacy:{threshold:1}}};
 assert.deepEqual(publicEnterpriseView(data),{kind:'denied'});
 assert.equal(JSON.stringify(publicEnterpriseView(data)).includes('SECRET'),false);
});
test('unexpected state changes do not mutate the server candidate',()=>{
 const candidate={kind:'unexpected',snapshot:{private:'SECRET'}};
 const before=JSON.stringify(candidate);
 assert.deepEqual(publicEnterpriseView(candidate),{kind:'denied'});
 assert.equal(JSON.stringify(candidate),before);
});
