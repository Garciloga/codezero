import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const content=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const files=[
 'supabase/qa/tests/nara-support-transactional-rls.sql',
 'supabase/qa/tests/nara-support-rpc-lifecycle.sql'
];
test('QA-only transactional Nara tests are roll-back-only and fail closed on production',()=>{
 for(const path of files){
   const sql=content(path);
   assert.match(sql,/BEGIN;/);
   assert.match(sql,/ROLLBACK;/);
   assert.doesNotMatch(sql,/\bCOMMIT\s*;/i);
   assert.match(sql,/NARA_QA_ONLY/);
   assert.match(sql,/qa_support_tickets_own/);
   assert.doesNotMatch(sql,/TRUNCATE|DROP TABLE|DELETE FROM/i);
 }
});
test('RLS test covers both owner roles, anonymous FAQ, and direct-write denial',()=>{
 const sql=content(files[0]);
 for(const term of ['SET LOCAL ROLE authenticated','SET LOCAL ROLE anon',
 'owner A ticket isolation','owner B ticket isolation',
 'owner A message isolation','owner B message isolation',
 'insufficient_privilege','nara-qa-draft-rollback']){
   assert.ok(sql.includes(term),term);
 }
});
test('Service RPC test verifies create/retry/conflict, another owner and actual replies',()=>{
 const sql=content(files[1]);
 for(const term of ['mutate_support_ticket(actor_a','mutate_support_ticket(actor_b',
  'idempotent retry created duplicate','REQUEST_CONFLICT','TICKET_NOT_FOUND',
  'own reply A','own reply B','support_ticket_messages']){
  assert.ok(sql.includes(term),term);
 }
});
