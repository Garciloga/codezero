import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const file=(name)=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const attemptSQL=file('supabase/migrations/20261028045100_detroid_attempt_store.sql');
const academicSQL=file('supabase/migrations/20261028045101_detroid_academic_evidence.sql');
const attemptAdapter=file('lib/detroid/supabase-attempt-repository.ts');
const academicAdapter=file('lib/detroid/supabase-academic-evidence.ts');
const server=file('lib/detroid/server.ts');
const route=file('app/api/detroid/route.ts');
const config=file('supabase/config.toml');

test('DBA RPC argument names match server-only attempt store adapter',()=>{
 assert.match(attemptAdapter,/import 'server-only'/);
 assert.match(attemptAdapter,/client\.rpc\('detroid_attempt_store'/);
 for(const arg of ['p_actor','p_action','p_id','p_expected','p_attempt']){
  assert.ok(attemptAdapter.includes(arg+':'),arg+' missing in attempt adapter');
  assert.match(attemptSQL,new RegExp('\\b'+arg+'\\b'));
 }
 assert.match(attemptSQL,/create or replace function public\.detroid_attempt_store\(p_actor uuid,p_action text,p_id text,p_expected bigint default null,p_attempt jsonb default null\)/i);
 assert.match(attemptAdapter,/if\(attempt&&\(attempt\.ownerId!==actorId\|\|attempt\.organizationId!==null\)\)/);
});

test('academic evidence RPC arguments match adapter and require human review',()=>{
 assert.match(academicAdapter,/import 'server-only'/);
 assert.match(academicAdapter,/client\.rpc\(rubric\?'submit_detroid_chapter_evidence':'submit_detroid_case_evidence'/);
 for(const arg of ['p_actor','p_attempt','p_expected','p_request','p_draft','p_assistance']){
  assert.ok(academicAdapter.includes(arg+':'),arg+' missing in academic adapter');
  assert.match(academicSQL,new RegExp('\\b'+arg+'\\b'));
 }
 assert.match(academicSQL,/create or replace function public\.submit_detroid_case_evidence\(p_actor uuid,p_attempt text,p_expected bigint,p_request uuid,p_draft text,p_assistance text\)/i);
 assert.match(academicSQL,/pending_human_review/i);
});

test('sandbox and personal-only gates remain in place; no client DB exposure',()=>{
 // A released candidate is allowed only in sandbox, OR in explicitly enabled production.
 // Keep BOTH branches fail-closed and never weaken the service-role-only RPC contracts.
 assert.ok(server.includes("env.CODEZERO_DETROID==='1'&&(workspaceSandboxEnabled(env)||"),'master flag and sandbox gate are required');
 assert.ok(server.includes("env.CODEZERO_DETROID_PRODUCTION==='1'&&workspaceProductionEnabled(env)"),'production requires its own flag and production gate');
 assert.ok(server.includes("personalChapterEntitled(identity,FIRST_CHAPTER.id,FIRST_CHAPTER.version)"),'personal entitlement must be enforced');
 assert.match(server,/FIRST_CHAPTER/);
 assert.match(route,/if\(!detroidEnabled\(\)\)return privateJson\(\{error:'NOT_FOUND'\},404\)/);
 assert.match(attemptSQL,/p_attempt->'organizationId' is distinct from 'null'::jsonb/);
 assert.match(attemptSQL,/revoke all on function public\.detroid_attempt_store\(uuid,text,text,bigint,jsonb\) from public,anon,authenticated/i);
 assert.match(attemptSQL,/grant execute on function public\.detroid_attempt_store\(uuid,text,text,bigint,jsonb\) to service_role/i);
 assert.match(academicSQL,/revoke all on function public\.submit_detroid_case_evidence\(uuid,text,bigint,uuid,text,text\) from public,anon,authenticated/i);
 assert.match(config,/\[db\.migrations\][\s\S]*?enabled = false/);
});

test('fresh install migrations do not masquerade as existing-QA upgrade',()=>{
 assert.match(attemptSQL,/DETROID_ATTEMPT_SCHEMA_PREEXISTS_RECONCILE_FIRST/);
 assert.match(academicSQL,/DETROID_ACADEMIC_SCHEMA_PREEXISTS_RECONCILE_FIRST/);
 const existing=file('supabase/qa/upgrade_drafts/20261028070000_detroid_attempt_store_existing_qa_upgrade.DRAFT.sql');
 assert.match(existing,/DETROID_QA_UPGRADE_HISTORY_FINGERPRINT_DRIFT/);
 assert.match(existing,/DETROID_QA_UPGRADE_PRIVILEGE_DRIFT/);
});
