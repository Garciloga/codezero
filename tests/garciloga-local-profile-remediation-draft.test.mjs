import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = new URL('../docs/operations/drafts/garciloga-profile-client-update-remediation.DRAFT.sql', import.meta.url);
const sql = readFileSync(path,'utf8');

test('remediation is intentionally outside executable migrations and marked proposal only', () => {
  assert.match(fileURLToPath(path), /docs[\\/]operations[\\/]drafts[\\/].+\.DRAFT\.sql$/);
  assert.match(sql, /PROPOSAL ONLY · DO NOT APPLY/);
  assert.match(sql, /NOT SATISFIED AUTOMATICALLY/);
  assert.match(sql, /Actual production permissions have NOT been inspected/);
  assert.match(sql, /local 127\.0\.0\.1:54323/);
});

test('draft removes table and explicit column UPDATE permissions for untrusted clients', () => {
  assert.match(sql, /revoke update on table public\.profiles from PUBLIC, anon, authenticated;/i);
  assert.match(sql, /pg_catalog\.pg_attribute/);
  assert.match(sql, /attrelid = 'public\.profiles'::regclass/);
  assert.match(sql, /revoke update \(%I\) on table public\.profiles from PUBLIC, anon, authenticated/i);
  assert.match(sql, /grant select, update on table public\.profiles to service_role;/i);
  assert.doesNotMatch(sql, /grant\s+(?:all|update|select\s*,\s*update)\s+on\s+(?:table\s+)?public\.profiles\s+to\s+(?:public|anon|authenticated)/i);
});

test('explicit requirements preserve human authorization and RLS acceptance', () => {
  assert.match(sql, /Test signed-in learner\/manager\/owner/);
  assert.match(sql, /Test server-only routes/);
  assert.match(sql, /rollback/);
  assert.match(sql, /CLIENT_UPDATE_DENIED/);
  assert.match(sql, /NOT E2E approval/);
});
