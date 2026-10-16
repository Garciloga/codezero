import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const source=file('../lib/business-intelligence/source.ts');
const route=file('../app/api/bi/[organizationId]/export/route.ts');
const page=file('../app/bi/[organizationId]/page.tsx');
const schema=file('../docs/business-intelligence/schema-review.sql');
test('BI live read uses caller session, never privileged service role',()=>{
 assert.match(source,/companyContext\(organizationId\)/);
 assert.match(source,/!context\|\|!context\.manager/);
 assert.match(source,/context\.supabase/);
 assert.doesNotMatch(source,/createAdminSupabase|service_role|SUPABASE_SERVICE_ROLE/);
});
test('live release requires approved view and per-org privacy gate',()=>{
 assert.match(source,/GARCILOGA_BI_APPROVED_VIEW/);
 assert.match(source,/liveSegmentsApproved\(process\.env,organizationId\)/);
 assert.match(source,/canReadSegment\(query,segmentsApproved\)/);
 assert.match(source,/restrictReport\(report,segmentsApproved\)/);
 assert.match(schema,/segment\s*=\s*'overall'/);
});
test('CSV and XLSX exports share authorization, no-store and privacy rejection',()=>{
 assert.match(route,/await loadBIReport\(organizationId,query\)/);
 assert.match(route,/canExportDetail\(query,liveSegmentsApproved\(process\.env,organizationId\)\)/);
 assert.match(route,/AMBIGUOUS_QUERY/);
 assert.match(route,/Cache-Control':['"]?\s*'private, no-store/);
 assert.match(route,/new Uint8Array\(body as Buffer\)/);
});
test('React client receives report summary without raw observations',()=>{
 assert.match(page,/observations:\s*_serverOnlyRows/);
 assert.match(page,/BIDashboard report=\{summary\}/);
 assert.doesNotMatch(page,/BIDashboard report=\{report\}/);
});
