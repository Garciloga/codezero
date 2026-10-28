import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const preflight=readFileSync(new URL('../supabase/qa/detroid_dba_preflight_readonly.sql',import.meta.url),'utf8');
const harness=readFileSync(new URL('../scripts/detroid-postgres-concurrency-check.mjs',import.meta.url),'utf8');

test('DBA preflight only reads catalog and migration history',()=>{
  assert.match(preflight,/select jsonb_pretty\(jsonb_build_object\(/i);
  assert.match(preflight,/supabase_migrations\.schema_migrations/);
  assert.match(preflight,/fresh_migrations_must_stop_for_reconciliation/);
  assert.doesNotMatch(preflight,/^\s*(?:create|alter|insert|delete|update|drop|truncate|grant|revoke|call|do)\b/im);
});

test('independent-connection harness refuses remote or nonempty databases',()=>{
  assert.match(harness,/DETROID_PG_TEST_DISPOSABLE/);
  assert.match(harness,/\^detroid_test_/);
  assert.match(harness,/localhost/);
  assert.match(harness,/Refusing non-empty database/);
  assert.match(harness,/DETROID_PG_DOCKER_CONTAINER/);
  assert.match(harness,/Refusing unexpected Docker container name/);
  assert.match(harness,/\/detroid-migrations\/20261028045100_detroid_attempt_store\.sql/);
  assert.match(harness,/\['exec','-i',dockerContainer,'psql'/);
  assert.match(harness,/Array\.from\(\{length:12\}/);
});
