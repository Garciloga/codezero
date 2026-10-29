// Deferred QA contract: author only during implementation; run at final gate.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const bridge=read('docs/garciloga-evolution/sql/import_stage_bridge_staging.sql');
const rollback=read('docs/garciloga-evolution/sql/import_stage_bridge_rollback_staging.sql');
const adapter=read('lib/future-modules/evolution-import-stage.ts');
const api=read('app/api/evolution/import-stage/route.ts');
const client=read('app/evolution/import-preview/import-lifecycle-client.tsx');
const realFixture=read('scripts/evolution-import-real-canonical-fixture.sql');
const stubFixture=read('scripts/evolution-import-stage-disposable-check.mjs');

test('private imported-position links are anchored to canonical rows and tenant team UUID',()=>{
 assert.match(bridge,/create table codezero_private\.evolution_import_row_links\(/);
 assert.match(bridge,/canonical_row_id uuid not null references public\.company_import_rows\(id\)/);
 assert.match(bridge,/position_key text not null references codezero_private\.position_programs\(position_key\)/);
 assert.match(bridge,/foreign key\(organization_id,team_id\)/);
 assert.match(bridge,/references public\.organization_teams\(organization_id,id\)/);
 assert.match(bridge,/primary key\(organization_id,batch_id,canonical_row_id\)/);
 assert.match(bridge,/unique\(canonical_row_id\)/);
 assert.match(bridge,/unique\(organization_id,external_employee_id\)/);
 assert.match(bridge,/enable row level security;/);
 assert.match(bridge,/revoke all on codezero_private\.evolution_import_row_links/);
 assert.doesNotMatch(bridge,/grant (select|insert|all) on codezero_private\.evolution_import_row_links to authenticated/i);
});

test('staging validates original external ID and canonical published position',()=>{
 assert.match(bridge,/v_external:=v_row->>1;v_position:=v_row->>4/);
 assert.match(bridge,/IMPORT_EXTERNAL_ID_INVALID/);
 assert.match(bridge,/IMPORT_UNKNOWN_POSITION/);
 assert.match(bridge,/v_position !~ '\^\[a-z0-9_\]\+\$'/);
 assert.match(bridge,/codezero_private\.position_programs/);
 assert.match(bridge,/IMPORT_TEAM_MAPPING_REQUIRED/);
 assert.match(bridge,/from public\.organization_teams/);
 assert.doesNotMatch(bridge,/set learning_position_key|update public\.organization_memberships/i);
});

test('exact SQL canonical row ID, tenant, team UUID and email are checked before linkage',()=>{
 assert.match(bridge,/from public\.company_import_rows r/);
 assert.match(bridge,/r\.organization_id=p_org and r\.batch_id=v_canonical_id/);
 assert.match(bridge,/r\.email=v_email and r\.role='learner'/);
 assert.match(bridge,/v_actual_team_id is distinct from v_team_id/);
 assert.match(bridge,/IMPORT_CANONICAL_TEAM_MISMATCH/);
 assert.match(bridge,/insert into codezero_private\.evolution_import_row_links/);
 assert.match(bridge,/IMPORT_INCOMPLETE_POSITION_MAPPING/);
});

test('rollback cascades private links only for complete, unqueued canonical staging',()=>{
 assert.match(bridge,/canonical_row_id uuid not null references public\.company_import_rows\(id\)\s+on delete cascade/);
 assert.match(bridge,/state<>'pending' or invitation_id is not null/);
 assert.match(bridge,/IMPORT_POSITION_MAPPING_CHANGED/);
 assert.match(bridge,/delete from public\.company_import_rows/);
 assert.match(rollback,/drop table if exists codezero_private\.evolution_import_row_links/);
 assert.match(rollback,/BRIDGE_AUDIT_HISTORY_PRESENT_NO_SCHEMA_ROLLBACK/);
 assert.doesNotMatch(bridge,/delete from auth\.users|delete from public\.organization_memberships/i);
});

test('team/position summary suppresses small cells and does not read employee email',()=>{
 const start=bridge.indexOf('create function public.evolution_import_stage_summary(');
 assert.ok(start>0);
 const summary=bridge.slice(start);
 assert.match(summary,/m\.role in \('owner','admin'\)/);
 assert.match(summary,/having pg_catalog\.count\(\*\)>=5/);
 assert.match(summary,/groupThreshold',5/);
 assert.match(summary,/team_name/);
 assert.match(summary,/position_key/);
 assert.doesNotMatch(summary,/external_employee_id|email|display_name|job_title/);
});

test('HTTP summary needs same triple flags and tenant-scoped server identity',()=>{
 assert.match(api,/export async function GET\(req:Request\)/);
 assert.match(api,/evolutionFeatureEnabled\('F4'\)/);
 assert.match(api,/GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL/);
 assert.match(api,/GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES/);
 assert.match(api,/activeAdmin\(org\)/);
 assert.match(api,/p_actor:session\.user\.id/);
 assert.match(api,/evolution_import_stage_summary/);
 assert.match(api,/group\.count<5/);
 assert.doesNotMatch(api,/inviteUserByEmail|upsertMembership/);
});

test('client displays only aggregates, never employee identifiers',()=>{
 assert.match(client,/mappingSummary\(id:string\)/);
 assert.match(client,/mapping\.groups\.map/);
 assert.match(client,/mapping\.mappedRows/);
 assert.match(client,/mapping\.groupThreshold/);
 assert.match(client,/grupos de al menos cinco personas/);
 assert.doesNotMatch(client,/mapping\.externalEmployeeId|mapping\.email/);
});

test('domain adapter checks published positions independently of preview',()=>{
 assert.match(adapter,/publishedPositionKeys:readonly string\[\]/);
 assert.match(adapter,/UNKNOWN_POSITION/);
 assert.match(adapter,/positionLinks:/);
 assert.match(adapter,/role:'learner' as const/);
 assert.match(adapter,/job_title:null/);
 assert.match(adapter,/writeEnabled:false/);
});

test('both future local fixtures include the published position catalog prerequisite',()=>{
 assert.match(realFixture,/create table codezero_private\.position_programs/);
 assert.match(stubFixture,/create table codezero_private\.position_programs/);
});
