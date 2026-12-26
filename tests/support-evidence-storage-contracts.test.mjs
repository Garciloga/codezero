import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('metadata inspection endpoint requires four flags, active staff and rate limit',()=>{
 const route=read('app/api/admin/support/evidence-review/verify/route.ts');
 for(const rule of [
  /CODEZERO_ENVIRONMENT!=='sandbox'/,
  /GARCILOGA_SUPPORT_OPERATOR_DESK!=='1'/,
  /GARCILOGA_SUPPORT_EVIDENCE_JOURNAL!=='1'/,
  /GARCILOGA_SUPPORT_EVIDENCE_VERIFY!=='1'/,
  /auth\.getUser\(\)/,/requireAdmin\(user\.id\)/,
  /consumeRateLimit\('support-evidence-verify:'\+user\.id,3,3600\)/,
  /'Cache-Control':'private, no-store'/
 ])assert.match(route,rule);
});
test('both support evidence diagnostics refuse incomplete ticket-reference reads',()=>{
 for(const path of [
  'app/api/admin/support/evidence-review/route.ts',
  'app/api/admin/support/evidence-review/verify/route.ts'
 ]){
  const route=read(path);
  assert.match(route,/\.select\('evidence_path',\{count:'exact'\}\)\.in\('evidence_path',paths\)\.limit\(1001\)/);
  assert.match(route,/count:(?:referenceCount|matchCount)/);
  assert.match(route,/(?:referenceCount|matchCount)\s*!==\s*(?:\(references\?\.length \?\? 0\)|matched\.length)/);
  assert.match(route,/status:503/);
 }
});
test('new verification is metadata-only, capped, and never modifies Storage',()=>{
 const route=read('app/api/admin/support/evidence-review/verify/route.ts');
 assert.match(route,/\.info\(path\)/);
 assert.match(route,/slice\(0,MAX_SUPPORT_STORAGE_INSPECTIONS\)/);
 assert.match(route,/\.limit\(SUPPORT_EVIDENCE_REVIEW_LIMIT\)/);
 assert.match(route,/deletionEnabled:false/);
 for(const forbidden of ['.download(','.remove(','.delete(','.update(','.insert(','.upload(']){
  assert.ok(!route.includes(forbidden),forbidden);
 }
});
test('review response never serializes identities, paths, media bodies, or provider errors',()=>{
 const route=read('app/api/admin/support/evidence-review/verify/route.ts');
 assert.match(route,/journalScanned:review\.scanned/);
 assert.match(route,/candidateCount:review\.reviewUnlinked/);
 assert.match(route,/unverified:inspected\.unverified/);
 assert.doesNotMatch(route,/Response\.json\(\s*\{(?:\.\.\.review|rows|paths|refs|error)/);
 assert.doesNotMatch(route,/getPublicUrl|createSignedUrl|download\(/);
});
test('staff navigation to Storage metadata verification is flag-gated',()=>{
 const page=read('app/admin/support/reports/page.tsx');
 assert.match(page,/GARCILOGA_SUPPORT_EVIDENCE_VERIFY==='1'/);
 assert.match(page,/href="\/api\/admin\/support\/evidence-review\/verify"/);
});
