import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SENSITIVE_PROFILE_COLUMNS, buildLocalEffectivePrivilegesSql } from '../scripts/garciloga-local-effective-privileges.mjs';

const scriptPath = fileURLToPath(new URL('../scripts/garciloga-local-effective-privileges.mjs', import.meta.url));

test('audits exactly the five privileged historical profile columns', () => {
  assert.deepEqual(SENSITIVE_PROFILE_COLUMNS, [
    'role', 'status', 'plan_name', 'stripe_customer_id', 'stripe_subscription_id'
  ]);
  const sql = buildLocalEffectivePrivilegesSql();
  for (const column of SENSITIVE_PROFILE_COLUMNS) {
    assert.equal(sql.split("('" + column + "')").length - 1, 1);
  }
});

test('inspects effective UPDATE grants from catalogs and never selects user data', () => {
  const sql = buildLocalEffectivePrivilegesSql();
  for (const catalog of ['pg_roles', 'pg_namespace', 'pg_class', 'pg_attribute', 'has_column_privilege']) {
    assert.ok(sql.includes('pg_catalog.' + catalog), catalog);
  }
  assert.doesNotMatch(sql, /\bfrom\s+(?:public\.profiles|auth\.users)\b/i);
  assert.doesNotMatch(sql, /\b(?:insert\s+into|delete\s+from|alter\s+table|create\s+table|grant\s+\w+\s+on|revoke\s+\w+\s+on|drop\s+table)\b/i);
  assert.match(sql, /http:\/\/127\.0\.0\.1:54323/);
});

test('missing role/table/column cannot be treated as safe; always blocks E2E', () => {
  const sql = buildLocalEffectivePrivilegesSql();
  for (const code of ['MISSING_AUTHENTICATED_ROLE','MISSING_PROFILE_TABLE',
    'MISSING_SENSITIVE_COLUMN','RLS_DISABLED','SENSITIVE_COLUMN_UPDATE_EXPOSED']) {
    assert.ok(sql.includes(code));
  }
  assert.match(sql, /case when t\.actor_oid is null or t\.profile_oid is null or a\.attnum is null then null/);
  assert.match(sql, /false as e2e_certified, false as production_approved/);
});

test('CLI produces stable offline SQL; rejects unexpected args', () => {
  const output = execFileSync(process.execPath, [scriptPath], {encoding: 'utf8'});
  assert.equal(output, buildLocalEffectivePrivilegesSql());
  assert.throws(() => execFileSync(process.execPath, [scriptPath, '--run'],
    {encoding: 'utf8', stdio: ['ignore','pipe','pipe']}));
});
