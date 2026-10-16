import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const source=file('../lib/business-intelligence/source.ts');
const route=file('../app/api/bi/[organizationId]/export/route.ts');
const http=file('../lib/business-intelligence/http-export.mjs');
const page=file('../app/bi/[organizationId]/page.tsx');
const schema=file('../docs/business-intelligence/schema-review.sql');
test('BI live read uses caller session, never privileged service role',()=>{
 assert.match(source,/companyContext\(organizationId\)/);
 assert.match(source,/!context\|\|!canReadBIOrganization\(context,organizationId\)/);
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
 assert.match(route,/handleBIExportRequest\(request,organizationId,loadBIReport,process\.env\)/);
 assert.match(http,/await loadBIReport\(organizationId,query\)/);
 assert.match(http,/canExportDetail\(query,liveSegmentsApproved\(env,organizationId\)\)/);
 assert.match(http,/AMBIGUOUS_QUERY/);
 assert.match(http,/'Cache-Control':'private, no-store/);
 assert.match(http,/new Uint8Array\(body\)/);
});
test('React client receives report summary without raw observations',()=>{
 assert.match(page,/observations:\s*_serverOnlyRows/);
 assert.match(page,/BIDashboard report=\{summary\}/);
 assert.doesNotMatch(page,/BIDashboard report=\{report\}/);
});

test('server validates real source against public v1 overall-only model before report generation',()=>{
 assert.match(source,/assertLiveReadModelV1\(rows\)/);
 assert.match(source,/collectBIRows\(/);
});
