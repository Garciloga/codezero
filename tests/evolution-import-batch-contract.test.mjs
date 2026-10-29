import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Git may checkout SQL/TS sources as CRLF on Windows; contract assertions
// compare source semantics, not platform-specific line terminators.
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const sql=read('docs/garciloga-evolution/sql/import_batch_staging.sql');
const route=read('app/api/evolution/import-plan/route.ts');
const check=(label,regexp)=>assert.match(sql,regexp,label);

test('private batch schema has no stored employee PII or public grants',()=>{
 check('private table',/create table codezero_private\.evolution_import_batches/);
 check('private audit',/create table codezero_private\.evolution_import_audit/);
 check('RLS batch',/alter table codezero_private\.evolution_import_batches enable row level security;/);
 check('RLS audit',/alter table codezero_private\.evolution_import_audit enable row level security;/);
 check('no grants',/revoke all on table codezero_private\.evolution_import_batches from public,anon,authenticated;/);
 assert.doesNotMatch(sql,/create table .*?\b(email|staff_email|raw_rows|imported_users)\b/i);
 assert.doesNotMatch(sql,/(auth\.admin|inviteUserByEmail|service_role_key|SUPABASE_SERVICE_ROLE_KEY)/);
});
test('only authenticated may execute, every SQL request identifies auth.uid',()=>{
 for(const name of ['prepare','decide','read']){
   check('public RPC '+name,new RegExp('create function public\\.evolution_import_batch_'+name+'\\('));
   check('grant authenticated '+name,new RegExp('grant execute on function public\\.evolution_import_batch_'+name+'\\([^;]+\\) to authenticated;'));
   check('revoke default '+name,new RegExp('revoke all on function public\\.evolution_import_batch_'+name+'\\([^;]+\\) from public,anon,authenticated;'));
 }
 assert.equal((sql.match(/v_actor:=auth\.uid\(\);/g)||[]).length,3);
 assert.equal((sql.match(/security definer set search_path=''/g)||[]).length,3);
 assert.equal((sql.match(/m\.role in \('owner','admin'\)/g)||[]).length,4, 'prepare + decide twice + read');
});
test('atomic audit has immutable trigger and CAS row lock',()=>{
 check('audit trigger',/create trigger evolution_import_audit_no_mutation/);
 check('audit immutable',/IMPORT_AUDIT_IMMUTABLE/);
 check('CAS lock',/where organization_id=p_org and batch_id=p_batch for update;/);
 check('revision conflict',/IMPORT_REVISION_CONFLICT/);
 check('idempotent action identity',/action_id=p_action/);
 check('same transaction audit',/insert into codezero_private\.evolution_import_audit/);
 assert.doesNotMatch(sql,/delete from public\.(profiles|organization_memberships)/);
});
test('plan API is sandbox-only, never grants staff access, and binds JWT session',()=>{
 assert.match(route,/evolutionFeatureEnabled\('F4'\)/);
 assert.match(route,/GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL==='1'/);
 assert.match(route,/trustedWorkspaceMutation\(req\)/);
 assert.match(route,/await workspaceUser\(\)/);
 assert.match(route,/\.eq\('user_id',session\.user.id\)/);
 assert.match(route,/!?\['owner','admin'\]\.includes\(m.role\)/);
 assert.match(route,/previewStaffImport/);
 assert.match(route,/previewFingerprint/);
 assert.match(route,/evolution_import_batch_prepare/);
 assert.match(route,/evolution_import_batch_decide/);
 assert.match(route,/evolution_import_batch_read/);
 assert.doesNotMatch(route,/\.insert\(|\.upsert\(|auth\.admin|inviteUserByEmail|createAdminSupabase/);
});
test('status receipts never expose emails, rows or a claim of execution',()=>{
 assert.match(route,/writeEnabled:false/);
 assert.match(route,/approvalSaved:false/);
 assert.match(sql,/row_count integer not null/);
 assert.match(sql,/fingerprint text not null/);
 assert.doesNotMatch(route,/return.*?staff/);
});

test('prepare and decide lock authorization rows before batch rows (deadlock regression)',()=>{
 const names=['prepare','decide'];
 for(const name of names){
   const start=sql.indexOf('create function public.evolution_import_batch_'+name+'(');
   const end=sql.indexOf('end $$;',start);
   assert.ok(start>=0&&end>start,'missing '+name+' SQL body');
   const body=sql.slice(start,end);
   const firstAuthLock=body.indexOf('for share of p,m,o;');
   const batchLock=body.indexOf('for update;');
   assert.ok(firstAuthLock>=0&&batchLock>firstAuthLock,
     name+' must lock membership BEFORE acquiring batch row');
 }
 const decide=sql.slice(sql.indexOf('create function public.evolution_import_batch_decide('));
 assert.match(decide,/-- Recheck after lock/);
});

test('two-backend runner targets only localhost disposable PostgreSQL',()=>{
 const runner=read('scripts/evolution-import-batch-parallel-postgres-check.mjs');
 assert.match(runner,/evolution_import_disposable_/);
 assert.match(runner,/localhost/);
 assert.match(runner,/Promise\.all\(\[left,right\]\)/);
 assert.match(runner,/LOCK_HELD/);
 assert.match(runner,/40001/);
 assert.match(runner,/audit\.trim\(\)\.split/);
 assert.doesNotMatch(runner,/supabase\.co|execute_sql|apply_migration/);
});

test('durable idempotency regression: identical concurrent actions and misuse of action IDs',()=>{
 const runner=read('scripts/evolution-import-batch-parallel-postgres-check.mjs');
 assert.match(runner,/REAL_POSTGRES_IMPORT_IDEMPOTENCY: PASS/);
 assert.match(runner,/decide\(winner\.actor,winner\.action\)/);
 assert.match(runner,/action id reused for reject/);
 assert.match(runner,/action id stolen by another admin/);
 assert.match(runner,/action id with changed revision/);
 assert.match(runner,/action id with changed fingerprint/);
 assert.match(runner,/same batch id with changed fingerprint/);
 assert.match(runner,/batch id stolen by another admin/);
 assert.match(runner,/Promise\.all\(\[\s*run\(identicalSql/);
 assert.match(runner,/two identical concurrent calls must append ONE approval/);
 assert.match(runner,/afterRetryAudit\.trim\(\)\.split/);
 assert.match(runner,/identicalAudit\.trim\(\)\.split/);
 assert.ok(runner.indexOf("REAL_POSTGRES_IMPORT_IDEMPOTENCY: PASS")>
  runner.indexOf("no direct DML"),'PASS must print only after permissions checks');
 const decide=sql.slice(sql.indexOf('create function public.evolution_import_batch_decide('));
 assert.ok(decide.indexOf('action_id=p_action')<decide.indexOf('IMPORT_REVISION_CONFLICT'),
  'exact action ID replay must be checked before stale revision');
 assert.ok(decide.indexOf('v_previous.actor_id is distinct from v_actor')<
    decide.indexOf('IMPORT_REVISION_CONFLICT'),
  'reused action ID by a different actor must not be silently accepted');
});

test('line-ending normalization is portable across Windows CRLF and Unix LF',()=>{
 const sample='-- preflight\r\nbegin;\r\ncreate function f();\r\ncommit;\r\n';
 assert.match(sample.replace(/\r\n?/g,'\n'),/\nbegin;\n/);
 assert.match(sample.replace(/\r\n?/g,'\n'),/commit;\n$/);
});

test('atomic DDL and fixed expiry on idempotent prepared batches',()=>{
 // Entire security-definer creation + revoke/grant must be one transaction;
 // PostgreSQL grants EXECUTE to PUBLIC by default until REVOKE.
 const statements=sql.trim();
 assert.match(statements,/^--[\s\S]*?\nbegin;\n/);
 assert.match(statements,/commit;\s*$/);
 assert.ok(statements.indexOf('begin;')<
   statements.indexOf('create function public.evolution_import_batch_prepare('));
 assert.ok(statements.lastIndexOf('commit;')>
   statements.lastIndexOf('grant execute on function public.evolution_import_batch_read('));
 const prepare=statements.slice(
   statements.indexOf('create function public.evolution_import_batch_prepare('),
   statements.indexOf('create function public.evolution_import_batch_decide('));
 assert.doesNotMatch(prepare,/v_row\.expires_at is distinct from p_expires_at/);
 assert.match(prepare,/v_row\.expires_at/);
 assert.match(prepare,/v_row\.requested_by is distinct from v_actor/);
 assert.match(prepare,/v_row\.fingerprint is distinct from p_fingerprint/);
 assert.match(prepare,/v_row\.row_count is distinct from p_rows/);
});

test('stable batch identity from admin and original expiry returned by server',()=>{
 assert.doesNotMatch(route,/import \{randomUUID\}/);
 assert.match(route,/if\(!isUuid\(body\.batchId\)/);
 assert.match(route,/hasOwnProperty\.call\(body,'expiresAt'\)/);
 assert.match(route,/const batch=body\.batchId;/);
 assert.match(route,/const expiry=new Date\(Date\.now\(\)\+3600000\)\.toISOString\(\)/);
 assert.match(route,/typeof r\.expiresAt==='string'/);
 assert.match(route,/safe\?\.expiresAt\?reply\(\{\.\.\.safe,approvalSaved:false\}/);
 assert.doesNotMatch(route,/expiresAt:expiry,approvalSaved:false/);
 const runner=read('scripts/evolution-import-batch-parallel-postgres-check.mjs');
 assert.match(runner,/prepare replay different TTL/);
 assert.match(runner,/replayReceipt\.expiresAt,originalPrepareReceipt\.expiresAt/);
 assert.match(runner,/prepAudit\.trim\(\),'prepare:1'/);
});
