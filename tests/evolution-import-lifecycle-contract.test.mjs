import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const page=read('app/evolution/import-preview/page.tsx');
const client=read('app/evolution/import-preview/import-lifecycle-client.tsx');
const css=read('app/evolution/import-preview/import-preview.module.css');
const audit=read('app/api/evolution/import-audit/route.ts');
const historySql=read('docs/garciloga-evolution/sql/import_batch_history_staging.sql');
const plan=read('app/api/evolution/import-plan/route.ts');

test('administrative lifecycle is hidden unless independent approval flag is on',()=>{
 assert.match(page,/evolutionFeatureEnabled\('F4'\)/);
 assert.match(page,/GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL==='1'/);
 assert.match(page,/GARCILOGA_EVOLUTION_IMPORT_STAGE_WRITES==='1'/);
 assert.match(page,/allowIntents&&<section/);
 assert.match(page,/allowStaging=\{allowStaging\}/);
 assert.match(page,/member\.active!==true/);
 assert.match(page,/!?\['owner','admin'\]\.includes\(member\.role\)/);
});

test('admin intent and staging use separate gated APIs and explicit confirmation',()=>{
 assert.match(client,/\/api\/evolution\/import-plan/);
 assert.match(client,/\/api\/evolution\/import-stage/);
 assert.match(client,/\/api\/evolution\/import-audit/);
 assert.match(client,/confirm\(kind==='approve'/);
 assert.match(client,/allowStaging&&/);
 assert.match(client,/getActionId\('stage',id,2\)/);
 assert.match(client,/getActionId\('rollback',id,3\)/);
 assert.match(client,/stage\(\)/);
 assert.match(client,/rollback\(\)/);
});

test('UUIDs are stable across retries; file changes do not discard active batch',()=>{
 assert.match(client,/batchRef\.current=id/);
 assert.match(client,/actionsRef\.current\[key\]/);
 assert.match(client,/input\.text\(\)/);
 assert.match(client,/setVerifiedForDecision\(false\);setMessage\(''\);setProblem\(''\)/);
 assert.doesNotMatch(client,/localStorage\.(setItem|getItem)|sessionStorage\.(setItem|getItem)/);
 assert.doesNotMatch(client,/useState<.*StaffImportRow/);
});

test('knowing a batch ID alone cannot enable approve or reject',()=>{
 assert.match(client,/setVerifiedForDecision\(false\)/);
 assert.match(client,/!verifiedForDecision/);
 assert.match(client,/Vuelve a preparar el mismo CSV/);
 assert.match(client,/!verifiedForDecision\} onClick=\{\(\)=>decide\('approve'\)/);
 assert.match(client,/!verifiedForDecision\} onClick=\{\(\)=>decide\('reject'\)/);
});

test('audit endpoint revalidates tenant membership and returns redacted events',()=>{
 assert.match(audit,/evolutionFeatureEnabled\('F4'\)/);
 assert.match(audit,/GARCILOGA_EVOLUTION_IMPORT_DURABLE_APPROVAL==='1'/);
 assert.match(audit,/workspaceUser\(\)/);
 assert.match(audit,/membership\.organization_id!==org/);
 assert.match(audit,/!?\['owner','admin'\]\.includes\(membership\.role\)/);
 assert.match(audit,/evolution_import_batch_history/);
 assert.match(audit,/Cache-Control':'private, no-store/);
 assert.doesNotMatch(audit,/service_role|createAdminSupabase|inviteUserByEmail|\.insert\(|\.upsert\(/);
 assert.doesNotMatch(audit,/rawCsv|rawRows|staffEmail|externalEmployeeId/);
});

test('SQL audit is atomic, private, idempotent-key-free and owner/admin only',()=>{
 assert.match(historySql,/\nbegin;\ndo \$preflight\$/);
 assert.match(historySql,/commit;\s*$/);
 assert.match(historySql,/security definer set search_path=''/);
 assert.match(historySql,/v_actor uuid:=auth\.uid\(\)/);
 assert.match(historySql,/m\.role in \('owner','admin'\)/);
 assert.match(historySql,/organization_id=p_org/);
 assert.match(historySql,/a\.revision/);
 assert.match(historySql,/recordedAt/);
 assert.match(historySql,/revoke all on function public\.evolution_import_batch_history/);
 assert.doesNotMatch(historySql,/'email'|'actionId'|'fingerprint'|'payload'/);
});

test('the data view exposes bounded counts and is responsive on small screens',()=>{
 assert.match(plan,/rowCount=r\.rowCount/);
 assert.match(plan,/r\.rowCount<=100/);
 assert.match(css,/\.batchMeta/);
 assert.match(css,/\.history/);
 assert.match(css,/@media\(max-width:640px\)/);
});
