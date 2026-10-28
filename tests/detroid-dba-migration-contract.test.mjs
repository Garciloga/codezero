import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const attempt=await readFile(new URL('../supabase/migrations/20261028045100_detroid_attempt_store.sql',import.meta.url),'utf8');
const academic=await readFile(new URL('../supabase/migrations/20261028045101_detroid_academic_evidence.sql',import.meta.url),'utf8');
const incremental=await readFile(new URL('../supabase/qa/upgrade_drafts/20261028070000_detroid_attempt_store_existing_qa_upgrade.DRAFT.sql',import.meta.url),'utf8');
const rollback=await readFile(new URL('../supabase/qa/rollback_drafts/detroid_attempt_store_qa_upgrade_rollback.DRAFT.sql',import.meta.url),'utf8');
test('Detroid migrated SQL preserves safety boundaries and atomic write semantics',()=>{
  assert.match(attempt,/create table if not exists codezero_private\.detroid_attempts/i);
  assert.match(attempt,/for update/);
  assert.match(attempt,/saved\.revision is distinct from p_expected/);
  assert.match(attempt,/INVALID_REQUEST_ID/);
  assert.match(attempt,/DETROID_ATTEMPT_SCHEMA_PREEXISTS_RECONCILE_FIRST/);
  assert.match(academic,/DETROID_ACADEMIC_SCHEMA_PREEXISTS_RECONCILE_FIRST/);
  assert.match(academic,/DETROID_ATTEMPT_SCHEMA_REQUIRED_FIRST/);
  assert.match(attempt,/\^\[a-zA-Z0-9_-\]\{1,100\}\$/);
  assert.match(attempt,/revoke all on function public\.detroid_attempt_store/);
  assert.match(academic,/create table if not exists codezero_private\.detroid_academic_submissions/i);
  assert.match(academic,/attempt_id text not null unique/);
  assert.match(academic,/pg_advisory_xact_lock/);
  assert.match(academic,/revoke all on function public\.submit_detroid_case_evidence/);
});

test('QA incremental upgrade gates on audited schema, history, RLS and grants',()=>{
 for(const term of ['DETROID_QA_UPGRADE_FUNCTION_DRIFT','DETROID_QA_UPGRADE_COLUMN_DRIFT',
  'DETROID_QA_UPGRADE_SECURITY_DRIFT','DETROID_QA_UPGRADE_PRIVILEGE_DRIFT',
  'DETROID_QA_UPGRADE_HISTORY_DRIFT','DETROID_QA_UPGRADE_VERIFY_FAILED']){
  assert.ok(incremental.includes(term),term);
 }
 assert.match(incremental,/create or replace/i);
 assert.doesNotMatch(incremental,/^\s*(create table|drop table|alter table|truncate|delete from|update codezero_private\.)/im);
 assert.match(incremental,/d84a4900c9e0caa68b070a4221a46db1/);
});

test('manual rollback reverses exactly the forward patch and remains outside migrations',()=>{
 const patch=incremental.match(/v_insert text := \$new_guard\$([\s\S]*?)\$new_guard\$/)?.[1];
 const inverse=rollback.match(/v_guard text := \$guard_contents\$([\s\S]*?)\$guard_contents\$/)?.[1];
 assert.ok(patch&&inverse);
 assert.equal(patch,inverse);
 assert.match(rollback,/DETROID_QA_ROLLBACK_VERSION_DRIFT/);
 assert.match(rollback,/4f2611ad6bd3459f304ed001f7e0c3e3/);
 assert.doesNotMatch(rollback,/^\s*(create table|drop table|alter table|truncate|delete from|update codezero_private\.)/im);
});
