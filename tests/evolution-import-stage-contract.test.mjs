import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const sql=read('docs/garciloga-evolution/sql/import_stage_bridge_staging.sql');
const api=read('app/api/evolution/import-stage/route.ts');
const plan=read('lib/future-modules/evolution-import-stage.ts');
const preimage=read('lib/future-modules/bulk-import-plan.ts');
test('bridge is a DRAFT migration and requires canonical imported schema',()=>{
 assert.match(sql,/begin;\ndo \$preflight\$/);
 assert.match(sql,/commit;\s*$/);
 for(const s of ['company_import_staging','company_import_rows','stage_company_import',
   'evolution_import_batches','evolution_import_audit'])assert.ok(sql.includes(s));
 assert.doesNotMatch(sql,/create table\s+public\.(profiles|organization_memberships|auth\.users)/i);
});
test('only trusted server role can execute stage/rollback SQL',()=>{
 for(const fn of [
   'public.evolution_import_stage(uuid,uuid,uuid,uuid,text)',
   'public.evolution_import_rollback_stage(uuid,uuid,uuid,uuid)',
 ]){
   assert.ok(sql.includes('revoke all on function '+fn+'\n from public,anon,authenticated;'));
   assert.ok(sql.includes('grant execute on function '+fn+'\n to service_role;'));
 }
 assert.equal((sql.match(/security definer set search_path=''/g)||[]).length,2);
 assert.equal((sql.match(/m\.role in \('owner','admin'\)/g)||[]).length,2);
 assert.doesNotMatch(sql,/auth\.uid\(\)/);
 assert.match(sql,/v_actor uuid:=p_actor/);
});
test('approved payload SHA256 is reverified inside PostgreSQL',()=>{
 assert.match(sql,/pg_catalog\.sha256\(pg_catalog\.convert_to\(p_payload,'UTF8'\)\)/);
 assert.match(sql,/v_hash is distinct from v_intent\.fingerprint/);
 assert.match(sql,/v_intent\.status<>'approved'/);
 assert.match(sql,/v_intent\.revision<>2/);
 assert.match(sql,/v_intent\.expires_at<=pg_catalog\.clock_timestamp\(\)/);
 assert.match(sql,/jsonb_array_length\(v_rows\)/);
 assert.match(sql,/v_count<>v_intent\.row_count/);
 assert.match(preimage,/export function previewFingerprintPayload/);
 assert.match(preimage,/update\(previewFingerprintPayload\(preview\)\)/);
});
test('reuses canonical staging, not a parallel membership or invitation writer',()=>{
 assert.match(sql,/v_canonical_id:=public\.stage_company_import\(/);
 assert.match(sql,/v_available:=v_limit-public\.company_seat_usage\(p_org\)/);
 assert.match(sql,/IMPORT_CAPACITY_CHANGED/);
 assert.match(sql,/where organization_id=p_org and name=v_row->>3/);
 assert.match(sql,/'role','learner'/);
 assert.match(sql,/IMPORT_INCOMPLETE_CANONICAL_STAGE/);
 assert.doesNotMatch(sql,/public\.create_company_invitation\(/);
 assert.doesNotMatch(sql,/public\.queue_company_import\(/);
 assert.doesNotMatch(sql,/inviteUserByEmail|auth\.users\s*\(|organization_memberships\s*set/i);
});
test('staging and audit transitions are in one transaction and idempotent',()=>{
 assert.match(sql,/canonical_batch_id=v_canonical_id,status='staged',revision=3/);
 assert.match(sql,/values\(p_org,p_batch,3,p_action,v_actor,'stage',2,v_hash\)/);
 assert.match(sql,/v_replay\.actor_id is distinct from v_actor/);
 assert.match(sql,/v_replay\.action<>'stage'/);
 assert.match(sql,/v_replay\.fingerprint<>v_hash/);
 assert.match(sql,/v_intent\.canonical_batch_id is null/);
});
test('rollback is compensating and forbidden after queue or invite',()=>{
 assert.match(sql,/v_intent\.status<>'staged'/);
 assert.match(sql,/state<>'pending' or invitation_id is not null/);
 assert.match(sql,/IMPORT_ALREADY_QUEUED_OR_CHANGED/);
 assert.match(sql,/delete from public\.company_import_rows/);
 assert.match(sql,/delete from public\.company_import_staging/);
 assert.match(sql,/status='rolled_back',revision=4/);
 assert.match(sql,/values\(p_org,p_batch,4,p_action,v_actor,'rollback',3,v_intent\.fingerprint\)/);
 assert.doesNotMatch(sql,/delete from auth\.users|delete from public\.organization_memberships/i);
});
test('server API has three feature gates and live tenant/admin authorization',()=>{
 assert.match(api,/evolutionFeatureEnabled\('F4'\)/);
 assert.match(api,/GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL==='1'/);
 assert.match(api,/GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES==='1'/);
 assert.match(api,/trustedWorkspaceMutation\(req\)/);
 assert.match(api,/workspaceUser\(\)/);
 assert.match(api,/\.eq\('user_id',session\.user\.id\)/);
 assert.match(api,/!?\['owner','admin'\]\.includes\(m\.role\)/);
 assert.match(api,/consumeRateLimit/);
 assert.match(api,/boundedJson\(req,64000\)/);
});
test('server passes only verified session identity to privileged stage/rollback',()=>{
 assert.equal((api.match(/createAdminSupabase\(\)\.rpc\(/g)||[]).length,2);
 assert.equal((api.match(/p_actor:session\.user\.id/g)||[]).length,2);
 assert.match(api,/session\.supabase\.rpc\('evolution_import_batch_read'/);
 assert.match(api,/approved\.fingerprint!==fingerprint/);
 assert.match(api,/previewFingerprintPayload\(preview\.value\)/);
 assert.match(api,/emailsSent:0/);
 assert.doesNotMatch(api,/inviteUserByEmail|\.upsert\(|\.insert\(/);
});
test('F4 adapter rejects tenant/role/seat mismatches and cannot activate writers',()=>{
 for(const k of ['TENANT_MISMATCH','FORBIDDEN','CAPACITY_CHANGED',
   'STALE_PREVIEW','TEAM_MAPPING_REQUIRED','NOT_APPROVED','EXPIRED'])
   assert.ok(plan.includes(k));
 assert.match(plan,/role:'learner' as const/);
 assert.match(plan,/writeEnabled:false/);
 assert.match(plan,/invitationsSent:0/);
 assert.match(plan,/canRollbackUnqueuedStage/);
});
