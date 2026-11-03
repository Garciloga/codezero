import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {isTalentFeatureEnabled} from '../../lib/talent/core/flags.ts';
import {networkEnvironmentEnabled} from '../../lib/talent/network/policy.ts';
import {BASELINE_STUB,seedSql,users,ids,uuid} from '../fixtures/talent-foundation.mjs';

test('global core kill switch overrides every tenant capability',()=>{
  const rows=[{flag:'talent.core',enabled:true},{flag:'talent.pipeline',enabled:true}];
  assert.equal(isTalentFeatureEnabled('talent.pipeline',{TALENT_ENABLED:'1'},rows),true);
  assert.equal(isTalentFeatureEnabled('talent.pipeline',{TALENT_ENABLED:'1',TALENT_FLAGS_DISABLED:'talent.core'},rows),false);
});
test('sourcing is off by default and blocked in production',()=>{
  const on={TALENT_ENABLED:'1',TALENT_NETWORK_ENABLED:'1'};
  assert.equal(networkEnvironmentEnabled({}),false);
  assert.equal(networkEnvironmentEnabled(on),true);
  for(const env of [{VERCEL_ENV:'production'},{NODE_ENV:'production'},{TALENT_FLAGS_DISABLED:'talent.core'},{TALENT_FLAGS_DISABLED:'talent.network'}])
    assert.equal(networkEnvironmentEnabled({...on,...env}),false);
});
test('SQL stage RPC rejects absent versions/requests and preserves CAS/replay',async()=>{
  const db=new PGlite();
  try{
    await db.exec(BASELINE_STUB);
    await db.exec(readFileSync('supabase/migrations/20261105090000_talent_foundation.sql','utf8'));
    await db.exec(seedSql());
    await db.exec(`select set_config('request.jwt.claim.sub','${users.recruiterA}',false);set role authenticated`);
    const move=(version,request,stage='screening')=>db.query('select talent_move_application_v1($1,$2,$3,$4) as r',[ids.appA,version,stage,request]);
    for(const version of [null,0,-1])await assert.rejects(move(version,uuid(910)),/TALENT_INVALID_INPUT/);
    await assert.rejects(move(1,null),/TALENT_INVALID_INPUT/);
    assert.equal((await move(1,uuid(910))).rows[0].r.version,2);
    assert.equal((await move(1,uuid(910))).rows[0].r.replay,true);
    await assert.rejects(move(1,uuid(911),'interview'),/TALENT_VERSION_CONFLICT/);
    await assert.rejects(move(2,uuid(910),'interview'),/TALENT_IDEMPOTENCY_CONFLICT/);
  }finally{await db.close();}
});
