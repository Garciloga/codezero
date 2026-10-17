import test from 'node:test';
import assert from 'node:assert/strict';
import {isolatedPgEnvironment, awaitPgObservation, ISOLATED_PG} from '../lib/identity-access/isolated-postgres-runner.mjs';
const base = {...ISOLATED_PG, PGPASSWORD: 'local-only', PATH: '/usr/bin:/bin'};
test('rejects every missing or mismatched fixed database parameter before any connection', () => {
  for (const key of [...Object.keys(ISOLATED_PG), 'PGPASSWORD']) {
    const env = {...base}; delete env[key];
    assert.throws(() => isolatedPgEnvironment(env), /ISOLATED_POSTGRES_REQUIRED/);
  }
  for (const [key,value] of [['PGHOST','qa.example.com'],['PGPORT','5432'], ['PGDATABASE','production'], ['IDENTITY_LOCAL_POSTGRES','0']]) {
    assert.throws(()=>isolatedPgEnvironment({...base,[key]:value}), /ISOLATED_POSTGRES_REQUIRED/);
  }
});
test('does not forward libpq hostaddr, service, options, passfile, certificate overrides', () => {
  const env = isolatedPgEnvironment({...base, PGHOSTADDR:'1.2.3.4', PGSERVICE:'prod', PGSERVICEFILE:'/tmp/remote',
    PGOPTIONS:'-c search_path=evil', PGPASSFILE:'/tmp/cred', PGSSLMODE:'verify-full', DATABASE_URL:'postgres://evil'});
  assert.deepEqual(Object.keys(env).sort(), ['PATH','LANG','PGHOST','PGPORT','PGDATABASE','PGUSER','PGPASSWORD','PGCONNECT_TIMEOUT'].sort());
  assert.equal(env.PGHOST,'127.0.0.1');
  assert.equal(env.PGCONNECT_TIMEOUT,'3');
  assert.equal(Object.isFrozen(env),true);
});
test('supports a real observation only after it becomes true', async () => {
  let reads=0, pauses=0;
  const found=await awaitPgObservation(async()=>++reads === 3,{attempts:5,delayMs:0,sleep:async()=>{pauses++}});
  assert.equal(found,true);assert.equal(reads,3);assert.equal(pauses,2);
});
test('returns false after all observations rather than treating an unobserved lock as proof', async()=>{
  let reads=0;
  const found=await awaitPgObservation(async()=>{reads++;return false;},{attempts:3,delayMs:0,sleep:async()=>{}});
  assert.equal(found,false);assert.equal(reads,3);
});
test('rejected query propagates instead of silently treating SQL errors as successful observation', async()=>{
  await assert.rejects(awaitPgObservation(async()=>{throw Error('database failed')},{attempts:3,delayMs:0,sleep:async()=>{}}), /database failed/);
});
test('invalid poll options fail closed',async()=>{
  for(const options of [{attempts:0},{attempts:101},{delayMs:-1},{delayMs:2000},{}]) {
    const o={...options,sleep:options.sleep};
    await assert.rejects(awaitPgObservation(async()=>true,o),/INVALID_POSTGRES_OBSERVATION/);
  }
});
