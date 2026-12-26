import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const dashboard=file('../app/bi/[organizationId]/bi-dashboard.tsx');
const http=file('../lib/business-intelligence/http-export.mjs');
const exporter=file('../lib/business-intelligence/export.mjs');
const declarations=file('../lib/business-intelligence/export.d.mts');
const server=file('../lib/business-intelligence/source.ts');
test('daily-trend download links remain scoped to the authenticated BI endpoint',()=>{
 assert.match(dashboard,/scope=trend'\}>Tendencia CSV/);
 assert.match(dashboard,/scope=trend'\}>Tendencia Excel/);
 assert.match(dashboard,/encodeURIComponent\(report\.organizationId\)/);
 assert.match(http,/await loadBIReport\(organizationId,query\)/);
 assert.match(http,/scope==='trend'\?csvTrendReport\(report\)/);
 assert.match(http,/private, no-store/);
});
test('trend scopes use aggregates, not individual or segment-level observation records',()=>{
 assert.match(exporter,/export function trendTable\(report\)/);
 assert.match(exporter,/const rows=report\.trend\.map\(point=>/);
 assert.match(exporter,/report\.measures\.map\(m=>missing\(point\.values\[m\.key\]\)\)/);
 assert.match(exporter,/scope==='trend'\?trendTable\(report\)/);
 assert.match(server,/assertLiveReadModelV1\(rows\)/);
 assert.match(server,/return \{report:restrictReport\(report,segmentsApproved\)/);
});
test('trend workbook is typed and keeps output metadata and worksheet filters',()=>{
 assert.match(declarations,/csvTrendReport\(report:BIReport\)/);
 assert.match(declarations,/scope\?:'summary'\|'detail'\|'trend'/);
 assert.match(exporter,/scope==='trend'\?'Tendencia'/);
 // The filter spans the widest row (xlsxTable extraction, #297), never just the header.
 assert.match(exporter,/const maxCols=records\.reduce\(\(n,row\)=>Math\.max\(n,row\.length\),0\)/);
 assert.match(exporter,/const filterRef='A1:'\+asColumn\(maxCols-1\)\+records\.length/);
 assert.match(exporter,/scope==='trend'\?\[16,16,\.\.\.report\.measures\.map\(\(\)=>23\),22\]/);
});
