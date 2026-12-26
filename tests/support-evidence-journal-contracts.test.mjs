import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('journal SQL remains a draft with backend-only table access and RLS',()=>{
 const sql=read('docs/operations/drafts/garciloga-support-evidence-journal.DRAFT.sql');
 for(const expected of [/DRAFT ONLY/,/create table if not exists public\.support_evidence_upload_journal/,
  /primary key\(owner_id,evidence_id\)/,/unique\(storage_path\)/,
  /enable row level security/,/revoke all on public\.support_evidence_upload_journal from public,anon,authenticated/,
  /grant select,insert on public\.support_evidence_upload_journal to service_role/,
  /revoke all on function public\.register_support_evidence_upload[\s\S]*from public,anon,authenticated/,
  /grant execute on function public\.register_support_evidence_upload[\s\S]*to service_role/]) {
  assert.match(sql,expected);
 }
 assert.doesNotMatch(sql,/delete from|drop table|truncate |storage\.objects/i);
});
test('RPC gates active actors and rejects conflicting replay fingerprints',()=>{
 const sql=read('docs/operations/drafts/garciloga-support-evidence-journal.DRAFT.sql');
 assert.match(sql,/where id=p_actor and status='active'/);
 assert.match(sql,/on conflict \(owner_id,evidence_id\) do nothing/);
 assert.match(sql,/EVIDENCE_REGISTRATION_CONFLICT/);
 assert.match(sql,/sha256/);
 assert.match(sql,/storage_path = owner_id::text/);
});
test('ticket creation registers evidence before uploading and fails closed',()=>{
 const route=read('app/api/support/tickets/route.ts');
 assert.match(route,/CODEZERO_ENVIRONMENT === "sandbox"/);
 assert.match(route,/GARCILOGA_SUPPORT_EVIDENCE_JOURNAL === "1"/);
 assert.match(route,/prepareSupportEvidenceJournal/);
 assert.match(route,/register_support_evidence_upload/);
 assert.match(route,/SUPPORT_EVIDENCE_JOURNAL_UNAVAILABLE/);
 assert.ok(route.indexOf('register_support_evidence_upload') < route.indexOf('.upload(evidencePath,image'));
});
test('review endpoint demands both sandbox feature flags and active staff',()=>{
 const route=read('app/api/admin/support/evidence-review/route.ts');
 for(const expected of [/CODEZERO_ENVIRONMENT !== 'sandbox'/,/GARCILOGA_SUPPORT_OPERATOR_DESK !== '1'/,
   /GARCILOGA_SUPPORT_EVIDENCE_JOURNAL !== '1'/,/auth\.getUser\(\)/,/requireAdmin\(user\.id\)/,
   /consumeRateLimit/,/\.limit\(SUPPORT_EVIDENCE_REVIEW_LIMIT\)/,/support_evidence_upload_journal/,
   /\.from\('support_tickets'\)/,/reviewSupportEvidenceJournal/]) assert.match(route,expected);
});
test('diagnostic hides personal identifiers and never touches Storage',()=>{
 const route=read('app/api/admin/support/evidence-review/route.ts');
 assert.match(route,/Response\.json\(\{scanned:review\.scanned,linked:review\.linked/);
 assert.doesNotMatch(route,/pathsForManualReview/);
 assert.match(route,/deletionEnabled:false/);
 assert.match(route,/'Cache-Control':'private, no-store'/);
 for(const forbidden of ['.storage.','.remove(','.delete(','.insert(','.update(']) assert.ok(!route.includes(forbidden),forbidden);
 assert.doesNotMatch(route,/Response\.json\(rows/);
});
test('staff link appears only under evidence-journal feature flag',()=>{
 const page=read('app/admin/support/reports/page.tsx');
 assert.match(page,/GARCILOGA_SUPPORT_EVIDENCE_JOURNAL==='1'/);
 assert.match(page,/href="\/api\/admin\/support\/evidence-review"/);
});
