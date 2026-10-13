import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildLocalDbSummarySql } from '../scripts/garciloga-local-db-summary.mjs';
import { buildLocalDbReadinessSql } from '../scripts/garciloga-local-db-readiness.mjs';

test('summary uses identical read-only catalog CTEs and all 15 checks', () => {
  const original = buildLocalDbReadinessSql();
  const compact = buildLocalDbSummarySql();
  assert.match(compact, /^-- Garciloga QA: catalog inspection ONLY/m);
  assert.match(compact, /from final group by gate, diagnostic order by gate, diagnostic;/);
  assert.match(compact, /count\(\*\)::integer as checks/);
  assert.equal((compact.match(/^    \('(?:ACC|ACA|SUP)-\d\d',/gm) ?? []).length, 14);
  assert.match(compact, /on_auth_user_created/);
  assert.match(compact, /false as e2e_certified, false as production_approved/);
  assert.equal(original.split('), final as (')[0],compact.split('), final as (')[0]);
});

test('summary SQL is read only and does not print user rows', () => {
  const sql = buildLocalDbSummarySql().split('\n')
    .filter(line => !line.trim().startsWith('--')).join('\n');
  assert.doesNotMatch(sql, /\b(?:insert|delete|update|alter|drop|truncate|create|grant|revoke|copy)\b/i);
  assert.doesNotMatch(sql, /\b(?:auth\.users\s+as|select\s+email|select\s+password|stripe_secret)\b/i);
  assert.doesNotMatch(sql, /select \* from final/);
});

test('generator refuses unexpected source query instead of silently modifying it', () => {
  assert.throws(() => buildLocalDbSummarySql('select * from public.profiles;'), /UNEXPECTED/);
  assert.throws(() => buildLocalDbSummarySql(buildLocalDbReadinessSql().replace('select * from final','select email from public.profiles')), /UNEXPECTED/);
});

test('CLI emits the deterministic query and has no implicit database connection', () => {
  const path = fileURLToPath(new URL('../scripts/garciloga-local-db-summary.mjs', import.meta.url));
  assert.equal(execFileSync(process.execPath, [path], { encoding: 'utf8' }), buildLocalDbSummarySql());
});
