// Deferred to the FINAL QA/E2E gate per project owner instruction.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8')
 .replace(/\r\n?/g,'\n');
const sql=read('docs/garciloga-evolution/sql/import_activation_preview_staging.sql');
const api=read('app/api/evolution/import-activation-preview/route.ts');
const page=read('app/evolution/import-preview/page.tsx');
const lifecycle=read('app/evolution/import-preview/import-lifecycle-client.tsx');
const handoff=read('app/evolution/import-preview/import-handoff-client.tsx');
const client=read('app/evolution/import-preview/import-activation-preview-client.tsx');
const parser=read('lib/future-modules/activation-readiness-contract.ts');
const runner=read('scripts/evolution-import-real-canonical-check.mjs');
const rollback=read('docs/garciloga-evolution/sql/import_handoff_review_rollback_staging.sql');

test('readiness SQL is a separate atomic, private, read-only RPC',()=>{
 assert.match(sql,/\nbegin;\ndo \$preflight\$/);
 assert.match(sql,/commit;\s*$/);
 assert.match(sql,/security definer set search_path=''/);
 assert.match(sql,/revoke all on function public\.evolution_import_activation_preview/);
 assert.match(sql,/grant execute on function public\.evolution_import_activation_preview\(uuid,uuid,uuid\)\n to service_role/);
 assert.doesNotMatch(sql,/grant execute .* to authenticated/);
 assert.doesNotMatch(sql,/\b(?:insert into|update|delete from) (?:auth|public)\./i);
 assert.doesNotMatch(sql,/public\.queue_company_import\(|public\.create_company_invitation\(|public\.set_training_position\(/);
});
test('approval and live staging digest are checked before announcing planning readiness',()=>{
 assert.match(sql,/m\.role in \('owner','admin'\)/);
 assert.match(sql,/p\.status='active'/);
 assert.match(sql,/m\.active/);
 assert.match(sql,/v_review\.status='approved_for_future_activation'/);
 assert.match(sql,/codezero_private\.evolution_handoff_snapshot\(p_org,p_batch\)/);
 assert.match(sql,/v_review\.mapping_digest=v_snapshot->>'mappingDigest'/);
 assert.match(sql,/v_review\.row_count=\(v_snapshot->>'rowCount'\)::integer/);
 assert.match(sql,/v_approved and v_valid and v_capacity_ok/);
 assert.match(sql,/exception when sqlstate '40001' then v_valid:=false/);
});
test('seats are informative and must be rechecked by future writer',()=>{
 assert.match(sql,/organization_contracts c/);
 assert.match(sql,/valid_until>pg_catalog\.clock_timestamp\(\)/);
 assert.match(sql,/public\.company_seat_usage\(p_org\)/);
 assert.match(sql,/CONTRACT_UNAVAILABLE/);
 assert.match(sql,/CAPACITY_CHANGED/);
 assert.match(sql,/seatsReserved',0/);
 assert.match(sql,/ACCOUNT_ACCEPTANCE_REQUIRED/);
 assert.match(sql,/POSITION_ASSIGNMENT_PENDING/);
 assert.match(sql,/ACTIVATION_WORKER_DISABLED/);
});
test('position aggregates suppress groups of fewer than five',()=>{
 assert.match(sql,/having pg_catalog\.count\(\*\)>=5/);
 assert.match(sql,/positionKey/);
 assert.match(sql,/groupThreshold',5/);
 assert.doesNotMatch(sql,/jsonb_build_object\(\s*'external_employee_id'/);
 assert.doesNotMatch(sql,/jsonb_build_object\(\s*'email'/);
});
test('API has five independent OFF-by-default flags, actual org authorization and no POST',()=>{
 assert.match(api,/evolutionFeatureEnabled\('F4'\)/);
 for(const flag of [
  'GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL',
  'GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES',
  'GARCILOGA_EVOLUTION_IMPORT_HANDOFF_REVIEW',
  'GARCILOGA_EVOLUTION_IMPORT_ACTIVATION_PREVIEW',
 ])assert.match(api,new RegExp(flag+"==='1'"));
 assert.match(api,/workspaceUser\(\)/);
 assert.match(api,/member\.user_id!==session\.user\.id/);
 assert.match(api,/!?\['owner','admin'\]\.includes\(member\.role\)/);
 assert.match(api,/p_actor:session\.user\.id/);
 assert.match(api,/consumeRateLimit/);
 assert.match(api,/parseActivationReadiness\(data,batch\)/);
 assert.doesNotMatch(api,/export async function POST|\.insert\(|\.update\(|\.upsert\(|inviteUserByEmail/);
});
test('future-readiness parser enforces all invariants and blocks fake success',()=>{
 assert.match(parser,/parseActivationReadiness/);
 assert.match(parser,/o\.activationEnabled!==false/);
 assert.match(parser,/o\.seatsReserved!==0/);
 assert.match(parser,/o\.positionGroups\.length>100/);
 assert.match(parser,/v\.count<5/);
 assert.match(parser,/o\.readyForFutureWorkflow!==calculated/);
 assert.match(parser,/ACCOUNT_ACCEPTANCE_REQUIRED/);
});
test('Orbit X UI only shows plan after valid reviewed handoff',()=>{
 assert.match(page,/GARCILOGA_EVOLUTION_IMPORT_ACTIVATION_PREVIEW==='1'/);
 assert.match(lifecycle,/allowActivationPreview=\{allowActivationPreview\}/);
 assert.match(handoff,/review\?\.status==='approved_for_future_activation'/);
 assert.match(handoff,/review\.reviewValid/);
 assert.match(client,/Revisar condiciones de incorporación/);
 assert.match(client,/Ninguna activación se puede ejecutar/);
 assert.doesNotMatch(client,/inviteUserByEmail|createUser|set_training_position|POST/);
});
test('final disposable integration runner loads the SQL and checks non-activation',()=>{
 assert.match(runner,/import_activation_preview_staging\.sql/);
 assert.match(runner,/evolution_import_activation_preview/);
 assert.match(runner,/activationEnabled/);
 assert.match(rollback,/drop function if exists public\.evolution_import_activation_preview/);
});
