import test from 'node:test';
import assert from 'node:assert/strict';
import {readWithFreshAuthorization} from '../lib/detroid/enterprise/read-guard.ts';

test('authorized read returns loaded data after two checks', async () => {
  const stages=[];
  const result=await readWithFreshAuthorization(async()=>stages.push('before'),async()=>{stages.push('load');return {secret:'synthetic'};},async r=>{assert.equal(r.secret,'synthetic');stages.push('after');});
  assert.deepEqual(stages,['before','load','after']);assert.deepEqual(result,{secret:'synthetic'});
});
test('authorization denial prevents repository from being queried', async()=>{
  let called=false;
  await assert.rejects(readWithFreshAuthorization(async()=>{throw Error('NOT_FOUND');},async()=>{called=true;return 'secret';},async()=>{}),/NOT_FOUND/);
  assert.equal(called,false);
});
test('revocation while repository is reading denies delivery', async()=>{
  let allowed=true;
  await assert.rejects(readWithFreshAuthorization(async()=>{if(!allowed)throw Error('NOT_FOUND');},async()=>{allowed=false;return {secret:'never returned'};},async()=>{if(!allowed)throw Error('NOT_FOUND');}),/NOT_FOUND/);
});
test('revoked team membership while fetching scenario denies delivery', async()=>{
  const data={seats:['learner']};let member=true;
  await assert.rejects(readWithFreshAuthorization(async()=>{if(!member)throw Error('NOT_FOUND');},async()=>{member=false;return data;},async v=>{if(!member||!v.seats.includes('learner'))throw Error('NOT_FOUND');}),/NOT_FOUND/);
});
test('post-read scope mismatch prevents leaking record', async()=>{
  await assert.rejects(readWithFreshAuthorization(async()=>{},async()=>({organizationId:'other'}),async data=>{if(data.organizationId!=='org-a')throw Error('NOT_FOUND');}),/NOT_FOUND/);
});
test('read failure propagates without returning partial result', async()=>{
  let post=false;
  await assert.rejects(readWithFreshAuthorization(async()=>{},async()=>{throw Error('STORE_DOWN');},async()=>{post=true;}),/STORE_DOWN/);
  assert.equal(post,false);
});
test('second authorization failure fails closed even for admin',async()=>{
  let active=true;
  await assert.rejects(readWithFreshAuthorization(async()=>{if(!active)throw Error('NOT_FOUND');},async()=>{active=false;return {report:'private'};},async()=>{if(!active)throw Error('NOT_FOUND');}),/NOT_FOUND/);
});
test('reads can independently verify row-level seat ownership after load', async()=>{
  const result=await readWithFreshAuthorization(async()=>{},async()=>({seats:['user-a','user-b'],owner:'org-a'}),async value=>{assert.equal(value.owner,'org-a');assert.ok(value.seats.includes('user-a'));});
  assert.deepEqual(result.seats,['user-a','user-b']);
});
