import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const file=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const page=file('../app/bi/[organizationId]/page.tsx');
const dashboard=file('../app/bi/[organizationId]/bi-dashboard.tsx');
const route=file('../app/api/bi/[organizationId]/export/route.ts');
const engine=file('../lib/business-intelligence/engine.mjs');
const declarations=file('../lib/business-intelligence/engine.d.mts');

test('dashboard renders quality without adding personally identifiable observations',()=>{
 assert.match(dashboard,/Calidad y cobertura de indicadores/);
 assert.match(dashboard,/report\.quality\.missingMeasures/);
 assert.match(dashboard,/report\.quality\.incompleteFlows/);
 assert.match(dashboard,/report\.quality\.staleSnapshots/);
 assert.match(dashboard,/report\.quality\.adoptionAvailable/);
 assert.doesNotMatch(dashboard,/report\.observations/);
 assert.match(page,/\{observations:\s*_serverOnlyRows,\.\.\.summary\}/);
 assert.match(page,/BIDashboard report=\{summary\}/);
});
test('quality is computed from existing aggregate measures and declared for typed UI',()=>{
 assert.match(engine,/export function assessBIQuality\(measures,adoption,asOfDay\)/);
 assert.match(engine,/quality=assessBIQuality\(measures,adoptionSummary,to\)/);
 assert.match(declarations,/export type BIQuality=/);
 assert.match(declarations,/quality:BIQuality;/);
 assert.doesNotMatch(engine,/fetch\(|\.supabase|service_role/);
});
test('the BI export route explicitly uses Node runtime for node:zlib',()=>{
 assert.match(route,/export const runtime='nodejs'/);
 assert.match(route,/handleBIExportRequest\(request,organizationId,loadBIReport,process\.env\)/);
});

test('BI dashboard presents comparable status independent from available KPI count',()=>{
 assert.match(dashboard,/report\.quality\.comparableMeasures/);
 assert.match(dashboard,/Variaciones comparables/);
 assert.match(declarations,/comparableMeasures:number/);
 assert.match(engine,/notComparableMeasures/);
});

test('quality UI distinguishes complete current and previous flow coverage',()=>{
 assert.match(dashboard,/completeCurrentFlows/);
 assert.match(dashboard,/completePreviousFlows/);
 assert.match(dashboard,/incompletePreviousFlows/);
 assert.match(declarations,/completeCurrentFlows:number/);
 assert.match(declarations,/completePreviousFlows:number/);
 assert.match(engine,/previousCoveredDays<m.previousExpectedDays/);
});
