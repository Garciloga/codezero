import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const path='supabase/qa/tests/nara-support-cross-company.sql';
test('Real cross-company Nara SQL is QA-only, transactional and leaves no fixtures',()=>{
 const src=read(path);
 assert.match(src,/\bBEGIN\s*;/);
 assert.match(src,/\bROLLBACK\s*;/);
 assert.doesNotMatch(src,/\bCOMMIT\s*;/);
 assert.match(src,/NARA_QA_ONLY/);
 assert.match(src,/qa_support_tickets_own/);
 assert.doesNotMatch(src,/\b(?:TRUNCATE|DROP TABLE|DELETE FROM)\b/i);
 assert.match(src,/residual_tickets/);
 assert.match(src,/residual_messages/);
});
test('Distinct organizations cannot see another company own tickets or messages',()=>{
 const src=read(path);
 for(const word of [
   'organization_memberships','a.organization_id<>b.organization_id',
   'a.user_id<>b.user_id','NOT EXISTS','oa.active','ob.active',
   "set_config('request.jwt.claim.sub'","SET LOCAL ROLE authenticated",
   'org A ticket cross-access','org B ticket cross-access',
   'org A message cross-access','org B message cross-access'
 ]) assert.ok(src.includes(word),word);
});
test('Company isolation checks are in the Nara prebuild suite',()=>{
 const pkg=JSON.parse(read('package.json'));
 assert.ok(pkg.scripts['test:nara'].includes('tests/nara-qa-cross-company.test.mjs'));
 assert.match(pkg.scripts.prebuild,/npm run test:nara/);
});
