// Authored for FINAL QA ONLY. Do not execute during implementation.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const sql=read('docs/garciloga-evolution/sql/import_handoff_review_staging.sql');
const route=read('app/api/evolution/import-handoff/route.ts');
const page=read('app/evolution/import-preview/page.tsx');
const panel=read('app/evolution/import-preview/import-lifecycle-client.tsx');
const client=read('app/evolution/import-preview/import-handoff-client.tsx');
const rollback=read('docs/garciloga-evolution/sql/import_handoff_review_rollback_staging.sql');

test('handoff is a separate durable approval, never the same import approval',()=>{
 assert.match(sql,/create table codezero_private\.evolution_import_handoffs/);
 assert.match(sql,/create table codezero_private\.evolution_import_handoff_audit/);
 assert.match(sql,/pending_review/);
 assert.match(sql,/approved_for_future_activation/);
 assert.match(sql,/rejected/);
 assert.match(sql,/voided/);
 assert.match(sql,/HANDOFF_STALE_REVISION/);
 assert.match(sql,/HANDOFF_REQUEST_CONFLICT/);
 assert.match(sql,/v_review\.revision<>p_expected_revision/);
 assert.match(sql,/mapping_digest/);
 assert.match(sql,/canonical_batch_id/);
});

test('handoff is authorized from verified member, full stage and exact mapping',()=>{
 assert.match(sql,/m\.role in \('owner','admin'\)/);
 assert.match(sql,/p\.status='active'/);
 assert.match(sql,/m\.active/);
 assert.match(sql,/o\.active/);
 assert.match(sql,/status='staged'/);
 assert.match(sql,/from public\.company_import_staging/);
 assert.match(sql,/state<>'pending' or invitation_id is not null/);
 assert.match(sql,/v_links<>v_count/);
 assert.match(sql,/r\.team_id=l\.team_id/);
 assert.match(sql,/v_review\.mapping_digest<>v_snapshot->>'mappingDigest'/);
 assert.match(sql,/HANDOFF_MAPPING_STALE/);
});

test('the handoff is not allowed to call invitation, activation or position writers',()=>{
 assert.doesNotMatch(sql,/\b(?:insert into|update|delete from) auth\.users\b/i);
 assert.doesNotMatch(sql,/\b(?:insert into|update|delete from) public\.organization_memberships\b/i);
 assert.doesNotMatch(sql,/\bpublic\.queue_company_import\s*\(/i);
 assert.doesNotMatch(sql,/\bpublic\.set_training_position\s*\(/i);
 assert.doesNotMatch(sql,/\bpublic\.create_company_invitation\s*\(/i);
 assert.doesNotMatch(sql,/\bpublic\.send_invitation\s*\(/i);
 assert.match(sql,/'activationEnabled',false,'invited',0,'assigned',0/);
});

test('private SQL uses RLS, immutable audit, atomic DDL and service-only RPC',()=>{
 assert.match(sql,/\nbegin;\ndo \$preflight\$/);
 assert.match(sql,/commit;\s*$/);
 assert.match(sql,/evolution_import_handoffs enable row level security/);
 assert.match(sql,/evolution_import_handoff_audit enable row level security/);
 assert.match(sql,/evolution_handoff_audit_no_mutation/);
 for(const name of [
  'evolution_import_handoff_prepare(uuid,uuid,uuid,uuid)',
  'evolution_import_handoff_decide(uuid,uuid,uuid,uuid,text,integer)',
  'evolution_import_handoff_read(uuid,uuid,uuid)'
 ]){
  assert.ok(sql.includes('revoke all on function public.'+name+
   '\n from public,anon,authenticated;'));
  assert.ok(sql.includes('grant execute on function public.'+name+
   '\n to service_role;'));
 }
 assert.doesNotMatch(sql,/grant .* to authenticated;/);
});

test('HTTP route remains invisible unless fourth independent flag and F4 sandbox enabled',()=>{
 assert.match(route,/evolutionFeatureEnabled\('F4'\)/);
 assert.match(route,/GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL==='1'/);
 assert.match(route,/GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES==='1'/);
 assert.match(route,/GARCILOGA_EVOLUTION_IMPORT_HANDOFF_REVIEW==='1'/);
 assert.match(route,/trustedWorkspaceMutation\(req\)/);
 assert.match(route,/workspaceUser\(\)/);
 assert.match(route,/boundedJson\(req,2048\)/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/p_actor:session\.user\.id/);
 assert.match(route,/activationEnabled:false,invited:0,assigned:0/);
});

test('server rejects unrecognized/privileged client fields and status conflicts',()=>{
 assert.match(route,/Object\.keys\(body\)/);
 assert.match(route,/fields\.some\(k=>!/);
 assert.match(route,/body\.action==='prepare'/);
 assert.match(route,/body\.action==='decide'/);
 assert.match(route,/body\.decision==='void'/);
 assert.match(route,/body\.expectedRevision!==2/);
 assert.match(route,/body\.expectedRevision!==1/);
 assert.match(route,/CONFLICT/);
 assert.doesNotMatch(route,/inviteUserByEmail|createUser|\.insert\(|\.upsert\(/);
});

test('UI explicitly separates import approval, staging and future handoff consent',()=>{
 assert.match(page,/GARCILOGA_EVOLUTION_IMPORT_HANDOFF_REVIEW==='1'/);
 assert.match(panel,/receipt\?\.status==='staged'/);
 assert.match(panel,/allowHandoff&&/);
 assert.match(client,/Consultar segunda revisión/);
 assert.match(client,/Autorizar plan futuro/);
 assert.match(client,/Rechazar plan/);
 assert.match(client,/Anular autorización/);
 assert.match(client,/confirm\(/);
 assert.match(client,/batchId/);
 assert.match(client,/actionIds\.current/);
 assert.match(client,/activationEnabled:false/);
 assert.doesNotMatch(client,/localStorage\.setItem|sessionStorage\.setItem/);
});

test('handoff status must be invalidated logically after rollback or queued staging',()=>{
 assert.match(sql,/exception when sqlstate '40001' then v_valid:=false/);
 assert.match(sql,/reviewValid',v_valid/);
 assert.match(client,/review\.reviewValid/);
 assert.match(client,/no puede usarse para activar colaboradores/);
 assert.match(client,/Activaciones: 0/);
});

test('schema rollback only exists for empty disposable handoff histories',()=>{
 assert.match(rollback,/HANDOFF_HISTORY_PRESENT_REFUSE_SCHEMA_ROLLBACK/);
 assert.match(rollback,/exists\(select 1 from codezero_private\.evolution_import_handoff_audit\)/);
 assert.match(rollback,/exists\(select 1 from codezero_private\.evolution_import_handoffs\)/);
 assert.match(rollback,/begin;[\s\S]*commit;\s*$/);
});
