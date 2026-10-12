import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildLocalDbReadinessSql, LOCAL_DB_REQUIREMENTS } from '../scripts/garciloga-local-db-readiness.mjs';

test('every DB-dependent pilot gate receives explicit local structure checks', () => {
  assert.deepEqual([...new Set(LOCAL_DB_REQUIREMENTS.map(x => x[0]))].sort(),
    ['ACA-01', 'ACA-02', 'ACC-01', 'ACC-05', 'SUP-01']);
  const sql = buildLocalDbReadinessSql();
  assert.match(sql, /pg_catalog\.pg_class/);
  assert.match(sql, /pg_catalog\.pg_policies/);
  assert.match(sql, /on_auth_user_created/);
  assert.match(sql, /'codezero_private', 'organization_access'/);
  assert.match(sql, /false as e2e_certified, false as production_approved/);
  assert.match(sql, /PRESENT_NEEDS_E2E/);
});

test('SQL is catalog SELECT only: no destructive commands, data rows, or credentials', () => {
  const sql = buildLocalDbReadinessSql();
  const withoutComments = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');
  assert.match(withoutComments.trim(), /^with required\(/i);
  assert.doesNotMatch(withoutComments, /\b(?:insert|update|delete|drop|alter|create|grant|revoke|truncate|execute|copy|select\s+\*)\b/i);
  assert.doesNotMatch(withoutComments, /\b(?:email|password|token|stripe|customer|credential|secret)\b/i);
  assert.match(withoutComments, /from final order by gate, resource;/);
});

test('duplicate checks and malicious identifiers fail closed', () => {
  const dup = [['ACC-01','public','profiles',true,true],['ACC-01','public','profiles',true,true]];
  assert.throws(() => buildLocalDbReadinessSql(dup), /DUPLICATE/);
  assert.throws(() => buildLocalDbReadinessSql([['ACC-01', 'public;drop', 'profiles', true, true]]), /UNSAFE/);
  assert.throws(() => buildLocalDbReadinessSql([['ACC-01', 'public', 'profiles', 1, true]]), /INVALID/);
});

test('generator CLI produces SQL only; no network or DB client is imported', () => {
  const stdout = execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/garciloga-local-db-readiness.mjs', import.meta.url))], { encoding:'utf8' });
  assert.equal(stdout, buildLocalDbReadinessSql());
  assert.doesNotMatch(stdout, /https?:\/\//);
});
