import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  buildLocalDataApiAccessSql, publicTablesFromRequirements, CHECKED_API_ROLES
} from '../scripts/garciloga-local-data-api-access.mjs';

const file = fileURLToPath(new URL('../scripts/garciloga-local-data-api-access.mjs', import.meta.url));

test('13 public tables are in scope; private organizations access excluded', () => {
  const items = publicTablesFromRequirements();
  assert.equal(items.length, 13);
  assert.ok(items.some(x => x.name === 'profiles' && x.gate === 'ACC-01'));
  assert.ok(items.some(x => x.name === 'support_ticket_messages' && x.gate === 'SUP-01'));
  assert.ok(!items.some(x => x.schema === 'codezero_private'));
  assert.deepEqual(CHECKED_API_ROLES, ['anon', 'authenticated', 'service_role']);
});

test('SQL checks effective rights per role and local object without accessing rows', () => {
  const sql = buildLocalDataApiAccessSql();
  assert.match(sql, /pg_catalog\.pg_roles/);
  assert.match(sql, /pg_catalog\.pg_namespace/);
  assert.match(sql, /pg_catalog\.pg_class/);
  assert.equal((sql.match(/pg_catalog\.has_table_privilege/g) ?? []).length, 4);
  for (const verb of ['SELECT', 'INSERT', 'UPDATE', 'DELETE']) {
    assert.ok(sql.includes("'" + verb + "'"));
  }
  assert.match(sql, /false as explicit_grant_verified, false as e2e_certified/);
  assert.match(sql, /false as production_approved/);
  assert.doesNotMatch(sql, /\bfrom\s+(?:public\.|auth\.)\w+/i);
  assert.doesNotMatch(sql, /\b(?:alter\s+table|grant\s+\w+\s+on|revoke\s+\w+\s+on|insert\s+into|delete\s+from|create\s+table|drop\s+table)\b/i);
});

test('missing tables, roles and RLS disabled always require review', () => {
  const sql = buildLocalDataApiAccessSql();
  for (const code of ['MISSING_LOCAL_ROLE', 'MISSING_LOCAL_TABLE',
    'RLS_DISABLED_REVIEW', 'EFFECTIVE_ACCESS_NEEDS_REVIEW']) {
    assert.ok(sql.includes("'" + code + "'"));
  }
  assert.match(sql, /2026-10-30/);
  assert.match(sql, /127\.0\.0\.1:54323/);
});

test('untrusted custom contract rejects SQL injection and duplicate public targets', () => {
  assert.throws(() => publicTablesFromRequirements([]), /EMPTY_API_CONTRACT/);
  assert.throws(() => publicTablesFromRequirements([['ACC-01', 'public', "profiles'); drop table x;--"]]), /INVALID_API_CONTRACT/);
  assert.throws(() => publicTablesFromRequirements([
    ['ACC-01', 'public', 'profiles'], ['ACC-05', 'public', 'profiles']
  ]), /DUPLICATE_API_RESOURCE/);
  assert.throws(() => publicTablesFromRequirements([
    ['ACC-01', 'codezero_private', 'organization_access']
  ]), /NO_PUBLIC_API_RESOURCES/);
});

test('CLI prints deterministic offline SQL; extra arguments forbidden', () => {
  const pass = spawnSync(process.execPath, [file], {encoding:'utf8',timeout:12000});
  assert.equal(pass.status, 0);
  assert.equal(pass.stdout, buildLocalDataApiAccessSql());
  const fail = spawnSync(process.execPath, [file,'--project=remote'], {encoding:'utf8',timeout:12000});
  assert.equal(fail.status, 2);
  assert.equal(fail.stdout, '');
  assert.doesNotMatch(fail.stderr, /remote/);
});
