import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LOCAL_STAGES,sanitizedEnvironment,statusForProcess,summarize} from '../scripts/e2e-local-master.mjs';

test('master runs a local release certificate and independent regressions',()=>{
  assert.deepEqual(LOCAL_STAGES.slice(0,3).map(s=>s.id),['dependencies','browsers','release-certificate']);
  assert.ok(LOCAL_STAGES.some(s=>s.id==='database'));
  assert.ok(LOCAL_STAGES.some(s=>s.id==='prisma-positions'));
  assert.equal(LOCAL_STAGES.some(s=>/actions|workflow|deploy/i.test(s.id)),false);
});
test('secrets and production environment do not reach the isolated tests',()=>{
  const env=sanitizedEnvironment({PATH:'/usr/bin',STRIPE_SECRET_KEY:'sk_live_redacted',
    SUPABASE_SECRET_KEY:'secret',DATABASE_URL:'postgresql://prod',
    NEXT_PUBLIC_SUPABASE_URL:'https://real.supabase.co',GARCILOGA_OPERATIONS_ENABLED:'1'});
  assert.equal(env.PATH,'/usr/bin');
  for(const key of ['STRIPE_SECRET_KEY','SUPABASE_SECRET_KEY','DATABASE_URL','NEXT_PUBLIC_SUPABASE_URL','GARCILOGA_OPERATIONS_ENABLED'])
    assert.equal(Object.hasOwn(env,key),false,key);
  assert.equal(env.CODEZERO_ENVIRONMENT,'sandbox');
});
test('failures and missing prerequisites cannot be reported as PASS',()=>{
  assert.equal(statusForProcess({status:0}),'PASS');
  assert.equal(statusForProcess({status:1}),'FAIL');
  assert.equal(statusForProcess({status:null,error:{code:'ETIMEDOUT'}}),'BLOCKED');
  assert.equal(statusForProcess({status:null,error:{code:'ENOENT'}}),'BLOCKED');
  assert.deepEqual(summarize([{status:'PASS'},{status:'BLOCKED'}]),
    {passed:1,failed:0,blocked:1,skipped:0,result:'BLOCKED'});
  assert.equal(summarize([{status:'FAIL'}]).result,'FAIL');
});
