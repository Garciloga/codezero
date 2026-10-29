import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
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
 assert.equal((sql.match(/m\.role in \('owner','admin'\)/g)||[]).length,3);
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
