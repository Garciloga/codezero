import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sql='supabase/qa/tests/nara-evidence-storage-denial.sql';
const metadata='supabase/qa/tests/nara-storage-policy-readonly.sql';
test('Private evidence metadata SQL never persists test records and fails closed outside QA',()=>{
 const content=source(sql);
 for(const token of ['BEGIN;','ROLLBACK;','NARA_QA_ONLY','qa_support_tickets_own',
  'support-ticket-evidence','SET LOCAL ROLE authenticated','foreign authenticated user'])
  assert.ok(content.includes(token),token);
 assert.doesNotMatch(content,/\bCOMMIT\s*;/);
 assert.doesNotMatch(content,/\b(?:DELETE FROM|TRUNCATE|DROP TABLE)\b/i);
});
test('Read-only storage inventory distinguishes permissive grants from restrictive gates',()=>{
 const content=source(metadata);
 assert.match(content,/permissive='PERMISSIVE'/);
 assert.match(content,/permissive='RESTRICTIVE'/);
 assert.match(content,/evidence_bucket_private/);
 assert.match(content,/unapproved_permissive_policies/);
 assert.doesNotMatch(content,/\b(?:INSERT INTO|UPDATE|DELETE FROM|DROP TABLE)\b/i);
});
test('Evidence checks remain part of Nara prebuild QA',()=>{
 const pkg=JSON.parse(source('package.json'));
 assert.ok(pkg.scripts['test:nara'].includes('tests/nara-storage-isolation.test.mjs'));
 assert.match(pkg.scripts.prebuild,/npm run test:nara/);
});
