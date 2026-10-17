import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const file=new URL('../scripts/identity-invitation-concurrency-check.mjs',import.meta.url);
const src=readFileSync(file,'utf8');
test('two-session PostgreSQL test runner has valid Node ESM syntax',()=>{
  assert.doesNotThrow(()=>execFileSync(process.execPath,['--check',file.pathname],{timeout:10000}));
});
test('runner requires explicit localhost-only new database and never accepts remote connection strings',()=>{
  for(const token of ["IDENTITY_LOCAL_POSTGRES:'1'","PGHOST:'127.0.0.1'","PGPORT:'55432'","PGDATABASE:'identity_access_ci'","PGUSER:'identity_access_ci'",
    "ISOLATED_POSTGRES_REQUIRED", "pg_catalog.pg_tables where schemaname='public'"])
    assert.ok(src.includes(token),token);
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
  assert.match(src,/Promise\.allSettled\(\[promiseA,promiseB\]\)/);
  assert.match(src,/exactlyOne\('simultaneous revocations',revoke\(FIRST\),revoke\(FIRST\)\)/);
  assert.match(src,/assert\.equal\(await audit\(FIRST\),1\)/);
});
test('runner races a synthetic accept against revoke without confusing it for real provider E2E',()=>{
  assert.match(src,/identity_ci_accept/);
  assert.match(src,/exactlyOne\('accept competing with revoke',accept\(SECOND\),revoke\(SECOND\)\)/);
  assert.match(src,/assert\.equal\(await audit\(SECOND\),1\)/);
  assert.match(src,/synthetic lock-order equivalent/);
});
test('runner crosses expiration boundary while revocation waits for a database lock',()=>{
  assert.match(src,/pg_sleep\(6\)/);
  assert.match(src,/pg_stat_activity where wait_event_type='Lock'/);
  assert.match(src,/assert\.ok\(blocked/);
  assert.match(src,/assert\.equal\(expiryOutcome\.ok,false/);
  assert.match(src,/assert\.equal\(await audit\(EXPIRING\),0\)/);
});
