import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const canonical=read('supabase/migrations/20261021113000_deferred_company_import.sql');
const entitlements=read('supabase/migrations/20261008062034_company_teams_entitlements.sql');
const fixture=read('scripts/evolution-import-real-canonical-fixture.sql');
const runner=read('scripts/evolution-import-real-canonical-check.mjs');
const docker=read('scripts/evolution-import-batch-docker.ps1');
test('real canonical migration is used unchanged, not a stub or fake writer',()=>{
 assert.match(runner,/apply\('supabase\/migrations\/20261021113000_deferred_company_import\.sql'\)/);
 assert.match(runner,/load\('supabase\/migrations\/20261021113000_deferred_company_import\.sql'\)/);
 assert.match(canonical,/create table public\.company_import_rows/);
 assert.match(canonical,/team_id uuid/);
 assert.match(canonical,/create function public\.stage_company_import\(/);
 assert.match(canonical,/insert into public\.company_import_rows/);
 assert.doesNotMatch(fixture,/create function public\.stage_company_import/);
 assert.doesNotMatch(runner,/create function public\.stage_company_import/);
});
test('real seat and permission helpers come from checked-in corporate migration',()=>{
 for(const name of ['codezero_private.company_verified_email','public.company_seat_usage','public.company_can_invite']){
   assert.ok(entitlements.includes('create function '+name+'('));
   assert.ok(runner.includes(name));
 }
 assert.match(runner,/const match=original\.match\(pattern\)/);
 assert.match(runner,/ok\(match\[0\],functionName\)/);
});
test('database is isolated and rejects nonlocal or pre-existing target',()=>{
 assert.match(runner,/LOCAL_DISPOSABLE_DATABASE_REQUIRED/);
 assert.match(runner,/localhost/);
 assert.match(runner,/127\.0\.0\.1/);
 assert.match(runner,/Existing test database must never be overwritten/);
 assert.match(runner,/create database '\+name/);
 assert.match(runner,/evolution_import_disposable_canonical/);
 assert.match(fixture,/create role service_role nologin bypassrls/);
});
test('real staging verifies email, team IDs, learner role and avoids invitations or new accounts',()=>{
 assert.match(runner,/assert\.deepEqual\(rows\.split/);
 assert.match(runner,/team_id/);
 assert.match(runner,/a@example\.com:learner:SALES/);
 assert.match(runner,/b@example\.com:learner:SUPPORT/);
 assert.match(runner,/select count\(\*\) from public\.organization_invitations/);
 assert.match(runner,/select count\(\*\) from auth\.users/);
 assert.match(runner,/select count\(\*\) from public\.organization_memberships/);
});
test('tenant, privileged browser access, SHA integrity, rollback and capacity are checked',()=>{
 assert.match(runner,/has_function_privilege\('authenticated'/);
 assert.match(runner,/has_table_privilege\('authenticated'/);
 assert.match(runner,/other tenant/);
 assert.match(runner,/manager/);
 assert.match(runner,/mutated fingerprint/);
 assert.match(runner,/idempotent stage/);
 assert.match(runner,/rollback identical replay/);
 assert.match(runner,/prepare:1,approve:2,stage:3,rollback:4/);
 assert.match(runner,/capacity fail closed/);
 assert.match(runner,/23514/);
});
test('PowerShell runs real canonical suite after earlier sandbox tests',()=>{
 const old=docker.indexOf('node scripts/evolution-import-stage-disposable-check.mjs');
 const actual=docker.indexOf('node scripts/evolution-import-real-canonical-check.mjs');
 assert.ok(old>0&&actual>old);
 assert.match(docker,/node --test tests\/evolution-import-real-canonical-contract\.test\.mjs/);
 assert.match(docker,/docker rm -f \$container/);
});
