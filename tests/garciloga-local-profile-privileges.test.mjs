import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildLocalProfilePrivilegeSql } from '../scripts/garciloga-local-profile-privileges.mjs';

const sql = () => buildLocalProfilePrivilegeSql();

test('audits effective UPDATE privileges of all actual local profile columns', () => {
  const s = sql();
  assert.match(s, /to_regclass\('public\.profiles'\)/);
  assert.match(s, /to_regrole\('authenticated'\)/);
  assert.match(s, /to_regrole\('anon'\)/);
  assert.match(s, /pg_catalog\.pg_attribute/);
  assert.match(s, /a\.attnum > 0 and not a\.attisdropped/);
  assert.match(s, /pg_catalog\.has_column_privilege\(/);
  assert.match(s, /'UPDATE'/);
  assert.match(s, /CLIENT_UPDATE_REQUIRES_REVIEW/);
  assert.match(s, /CLIENT_UPDATE_DENIED/);
  assert.doesNotMatch(s, /where column_name in\s*\(/i);
});

test('missing profiles or database roles cannot silently pass', () => {
  const s = sql();
  assert.match(s, /MISSING_PROFILE_TABLE/);
  assert.match(s, /MISSING_LOCAL_ROLE/);
  assert.match(s, /MISSING_PROFILE_COLUMNS/);
  assert.match(s, /relation_oid is null or authenticated_oid is null/);
  assert.match(s, /false as e2e_certified, false as production_approved/);
});

test('generated SQL only interrogates catalogs and privileges, never mutates', () => {
  const s = sql().split('\n').filter(l => !l.trimStart().startsWith('--')).join('\n');
  assert.match(s.trimStart(), /^with target as \(/);
  assert.match(s, /from results\s+order by diagnostic, column_name;/);
  assert.doesNotMatch(s, /\b(?:insert\s+into|delete\s+from|update\s+public|alter\s+table|create\s+table|drop\s+table|grant\s+update|revoke\s+update|execute|copy\s+public)\b/i);
  assert.doesNotMatch(s, /\b(?:auth\.users|stripe_customer_id|email_address|password_hash|token_secret)\b/i);
});

test('CLI prints deterministic SQL and never takes connection parameters', () => {
  const path = fileURLToPath(new URL('../scripts/garciloga-local-profile-privileges.mjs', import.meta.url));
  const result = spawnSync(process.execPath,[path],{encoding:'utf8',timeout:12000});
  assert.equal(result.status,0);
  assert.equal(result.stdout,sql());
  const invalid = spawnSync(process.execPath,[path,'--url=https://cloud.invalid'],{encoding:'utf8',timeout:12000});
  assert.equal(invalid.status,2);
  assert.equal(invalid.stdout,'');
  assert.doesNotMatch(invalid.stderr,/cloud\.invalid/);
});
