import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const attempt=await readFile(new URL('../supabase/migrations/20261028045100_detroid_attempt_store.sql',import.meta.url),'utf8');
const academic=await readFile(new URL('../supabase/migrations/20261028045101_detroid_academic_evidence.sql',import.meta.url),'utf8');
test('Detroid migrated SQL preserves safety boundaries and atomic write semantics',()=>{
  assert.match(attempt,/create table if not exists codezero_private\.detroid_attempts/i);
  assert.match(attempt,/for update/);
  assert.match(attempt,/saved\.revision is distinct from p_expected/);
  assert.match(attempt,/INVALID_REQUEST_ID/);
  assert.match(attempt,/\^\[a-zA-Z0-9_-\]\{1,100\}\$/);
  assert.match(attempt,/revoke all on function public\.detroid_attempt_store/);
  assert.match(academic,/create table if not exists codezero_private\.detroid_academic_submissions/i);
  assert.match(academic,/attempt_id text not null unique/);
  assert.match(academic,/pg_advisory_xact_lock/);
  assert.match(academic,/revoke all on function public\.submit_detroid_case_evidence/);
});
