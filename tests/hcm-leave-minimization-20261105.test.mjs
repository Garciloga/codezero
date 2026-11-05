import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('business continuity coverage never queries or displays absence notes',()=>{
 const ui=read('app/business/operations/[organizationId]/coverage/page.tsx');
 assert.match(ui,/business_ops_absences/);
 assert.match(ui,/select\('id,user_id,starts_on,ends_on,kind,created_by'\)/);
 assert.doesNotMatch(ui,/a\.note|name="note"|kind,note,created_by/);
 assert.match(ui,/no captura ni muestra diagnósticos/i);
});

test('business continuity absence recording ignores legacy free-text note payloads',()=>{
 const actions=read('app/business/operations/[organizationId]/actions.ts');
 const begin=actions.indexOf('export async function recordAbsence(');
 const end=actions.indexOf('export async function deleteAbsence(',begin);
 assert.ok(begin>=0&&end>begin);
 const body=actions.slice(begin,end);
 assert.match(body,/\.from\('business_ops_absences'\)\.insert\(/);
 assert.match(body,/organization_id:c\.ctx\.organizationId/);
 assert.doesNotMatch(body,/note:/);
 assert.doesNotMatch(body,/f,'note'/);
});

test('coverage analysis and report are built from dates, not medical narratives',()=>{
 const queries=read('lib/business-operations/queries.ts');
 const exportRoute=read('app/api/business/operations/[organizationId]/reports/route.ts');
 assert.match(queries,/select\('user_id,starts_on,ends_on'\)/);
 assert.match(exportRoute,/business_ops_absences'\)\.select\('user_id,starts_on,ends_on'\)/);
 assert.doesNotMatch(exportRoute,/absence.*note|absence.*diagnos/i);
});
