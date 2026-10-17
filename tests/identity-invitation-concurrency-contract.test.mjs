import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const file=new URL('../scripts/identity-invitation-concurrency-check.mjs',import.meta.url);
const src=readFileSync(file,'utf8');
const helper=readFileSync(new URL('../lib/identity-access/isolated-postgres-runner.mjs',import.meta.url),'utf8');
test('two-session PostgreSQL test runner has valid Node ESM syntax',()=>{
  assert.doesNotThrow(()=>execFileSync(process.execPath,['--check',file.pathname],{timeout:10000}));
});
test('runner requires explicit localhost-only new database and never accepts remote connection strings',()=>{
  for(const token of ["IDENTITY_LOCAL_POSTGRES: '1'","PGHOST: '127.0.0.1'","PGPORT: '55432'","PGDATABASE: 'identity_access_ci'","PGUSER: 'identity_access_ci'",
    "ISOLATED_POSTGRES_REQUIRED"]) assert.ok(helper.includes(token),token);
  assert.ok(src.includes("pg_catalog.pg_tables where schemaname='public'"));
  assert.match(src,/const env=isolatedPgEnvironment\(\)/);
  assert.doesNotMatch(src,/\.\.\.process\.env/);
  assert.match(helper,/PGHOSTADDR, PGSERVICE, PGOPTIONS/);
  assert.doesNotMatch(src,/postgres(?:ql)?:\/\/|supabase\.co|https?:\/\/|process\.env\.DATABASE_URL/);
  assert.doesNotMatch(src,/DROP DATABASE|DROP SCHEMA|drop table/i);
});
test('runner loads the exact un-applied migration rather than rewriting its function',()=>{
  assert.match(src,/20261016_revoke_company_invitation_atomic\.DRAFT\.sql/);
  assert.match(src,/await file\(draft\.pathname\)/);
  assert.doesNotMatch(src,/supabase db push|CREATE OR REPLACE FUNCTION public\.revoke_company_invitation/);
});
test('runner uses two independent psql processes to race duplicate revocations',()=>{
  assert.match(src,/execFile\('psql'/);
  assert.match(src,/const pair=await Promise\.all\(\[promiseA,promiseB\]\)/);
  assert.match(src,/exactlyOne\('simultaneous revocations',\(\)=>revoke\(FIRST\),\(\)=>revoke\(FIRST\),\['INVITATION_UNAVAILABLE'\]\)/);
  assert.match(src,/assert\.equal\(await audit\(FIRST\),1\)/);
});
test('runner races a synthetic accept against revoke without confusing it for real provider E2E',()=>{
  assert.match(src,/identity_ci_accept/);
  assert.match(src,/exactlyOne\('accept competing with revoke',\(\)=>accept\(SECOND\),\(\)=>revoke\(SECOND\),\['INVITATION_UNAVAILABLE','NO_LONGER_PENDING'\]\)/);
  assert.match(src,/assert\.equal\(await audit\(SECOND\),1\)/);
  assert.match(src,/synthetic lock-order equivalent/);
});
test('runner crosses expiration boundary while revocation waits for a database lock',()=>{
  assert.match(src,/await beginOrganizationBlock\(\)/);
  assert.match(src,/await lockedSessions\(2,label\)/);
  assert.match(src,/await lockedSessions\(1,'expiration race'\)/);
  assert.match(src,/pg_stat_activity where datname='identity_access_ci'/);
  assert.match(src,/assert\.equal\(holding,true/);
  assert.match(src,/expires_at > clock_timestamp\(\)/);
  assert.match(src,/assertExpectedPgConflict\(expiryOutcome,\['INVITATION_UNAVAILABLE'\]\)/);
  assert.match(src,/assert\.equal\(await audit\(EXPIRING\),0\)/);
});

test('race RPCs run under invoker service_role permissions, never fixture superuser',()=>{
  assert.match(src,/const revoke=x=>sql\(`set role service_role;select public.revoke_company_invitation/);
  assert.match(src,/grant execute on function public.revoke_company_invitation/);
  assert.match(src,/grant select on public.organizations/);
  assert.match(src,/grant update on public.organization_invitations to service_role/);
  assert.match(src,/has_function_privilege\('authenticated'/);
  assert.match(src,/has_function_privilege\('service_role'/);
  assert.match(src,/await assert.rejects\(sql\(`set role authenticated/);
});
test('a lock holder must be observed before clients are started, and both wait in pg_stat_activity',()=>{
  const first=src.indexOf('const blocker=await beginOrganizationBlock();');
  const second=src.indexOf('const promiseA=capture(startA),promiseB=capture(startB);');
  const third=src.indexOf('await lockedSessions(2,label);');
  assert.ok(first>0 && second>first && third>second);
  assert.match(src,/wait_event='PgSleep'/);
  assert.match(src,/wait_event_type='Lock'/);
  assert.match(src,/const release=await blocker/);
});

test('runner classifies specific invitation conflicts and does not count arbitrary PostgreSQL failures',()=>{
  assert.match(src,/assertPgRaceResult\(pair,expectedConflicts\)/);
  assert.match(src,/assertExpectedPgConflict\(expiryOutcome,\['INVITATION_UNAVAILABLE'\]\)/);
  assert.doesNotMatch(src,/pair\.filter\(x=>x\.status==='rejected'\)\.length/);
  assert.doesNotMatch(src,/expiryOutcome\.ok,false/);
});
test('both contenders are captured immediately and drained when the lock observation fails',()=>{
  assert.match(src,/const capture=start=>Promise\.resolve\(\)\.then\(start\)\.then\(/);
  assert.match(src,/reason=>\(\{status:'rejected',reason\}\)/);
  assert.match(src,/try \{ await lockedSessions\(2,label\); \} catch\(error\) \{ observationError=error; \}/);
  assert.match(src,/const release=await blocker;/);
  assert.match(src,/const pair=await Promise\.all\(\[promiseA,promiseB\]\)/);
  assert.match(src,/if \(observationError\) throw observationError/);
});
