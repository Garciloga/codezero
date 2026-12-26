import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('backfill migration is DRAFT and keeps ownership, SHA and ticket data intact',()=>{
 const sql=read('docs/operations/drafts/garciloga-support-evidence-pagination.DRAFT.sql');
 assert.match(sql,/DRAFT ONLY/);
 assert.match(sql,/add column if not exists scan_id bigint/);
 assert.match(sql,/create sequence if not exists/);
 assert.match(sql,/set scan_id=nextval/);
 assert.match(sql,/where scan_id is null/);
 assert.match(sql,/create unique index if not exists/);
 assert.match(sql,/alter column scan_id set not null/);
 assert.doesNotMatch(sql,/delete from|truncate |drop table|alter table public\.(?:profiles|subscriptions|crm_)/i);
});
test('sequence requires only backend identity and exposes no public write permission',()=>{
 const sql=read('docs/operations/drafts/garciloga-support-evidence-pagination.DRAFT.sql');
 assert.match(sql,/owned by public\.support_evidence_upload_journal\.scan_id/);
 assert.match(sql,/revoke all on sequence[\s\S]*from public,anon,authenticated/);
 assert.match(sql,/grant usage on sequence[\s\S]*to service_role/);
});
test('manual pages are guarded, throttled and bounded',()=>{
 const route=read('app/api/admin/support/evidence-review/pages/route.ts');
 for(const x of [/CODEZERO_ENVIRONMENT !== 'sandbox'/,/GARCILOGA_SUPPORT_OPERATOR_DESK !== '1'/,
  /GARCILOGA_SUPPORT_EVIDENCE_JOURNAL !== '1'/,/GARCILOGA_SUPPORT_EVIDENCE_PAGES !== '1'/,
  /auth\.getUser\(\)/,/requireAdmin\(user\.id\)/,/consumeRateLimit/,
  /SUPPORT_EVIDENCE_PAGE_SIZE\+1/,/\.gt\('scan_id',cursor\.after\)\.lte\('scan_id',snapshot\)/])assert.match(route,x);
});
test('pagination refuses incomplete reference and evidence queries',()=>{
 const route=read('app/api/admin/support/evidence-review/pages/route.ts');
 assert.match(route,/remainingCount>SUPPORT_EVIDENCE_PAGE_SIZE && rows\.length<=SUPPORT_EVIDENCE_PAGE_SIZE/);
 assert.match(route,/referenceCount!==matched\.length/);
 assert.match(route,/count:'exact'/);
 assert.match(route,/status:503/);
});
test('page outputs only aggregates, never reads or changes Storage',()=>{
 const route=read('app/api/admin/support/evidence-review/pages/route.ts');
 for(const forbidden of ['.storage.from(','.download(','.upload(','.remove(','.delete(','.update('])assert.ok(!route.includes(forbidden),forbidden);
 assert.match(route,/deletionEnabled:false/);
 assert.match(route,/'Cache-Control':'private, no-store'/);
 assert.doesNotMatch(route,/Response\.json\(\s*(?:rows|page|refs|paths|matched)/);
});
