import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql = readFileSync('supabase/local_qa_drafts/070_mvp_qa_acceptance.sql', 'utf8');
const runner = readFileSync('scripts/qa-full-foundation-postgres-ci.sh','utf8');
const workflow = readFileSync('.github/workflows/garciloga-local-qa.yml','utf8');

test('MVP QA SQL rejects ungated runs and cannot commit synthetic data', () => {
  assert.match(sql, /current_setting\('garciloga\.qa_ci_disposable',true\)/);
  assert.match(sql, /IS DISTINCT FROM 'isolated-postgres17'/);
  assert.match(sql, /DISPOSABLE_QA_CONTEXT_REQUIRED/);
  assert.match(sql, /ROLLBACK;\s*$/);
  assert.doesNotMatch(sql, /\bCOMMIT\s*;/i);
  assert.doesNotMatch(sql, /\b(?:DROP\s+(?:SCHEMA|DATABASE|TABLE)|TRUNCATE\s+|DELETE\s+FROM\s+auth\.users)\b/i);
});

test('MVP QA SQL exercises two synthetic tenants and all critical reads', () => {
  assert.match(sql, /11111111-1111-4111-8111-111111111111/);
  assert.match(sql, /22222222-2222-4222-8222-222222222222/);
  assert.match(sql, /example\.invalid/);
  for (const table of ['profiles','usage_monthly','lesson_progress','support_tickets',
    'support_ticket_messages','organizations','organization_memberships']) {
    assert.match(sql, new RegExp('SELECT count\\(\\*\\) FROM public\\.' + table));
  }
  assert.match(sql, /codezero_private\.organization_access/);
  assert.match(sql, /TENANT_A_RLS_OR_FREE_TIER_FAILURE/);
  assert.match(sql, /TENANT_B_RLS_OR_FREE_TIER_FAILURE/);
  assert.match(sql, /TENANT_A_CROSS_TENANT_LEAK/);
  assert.match(sql, /TENANT_B_CROSS_TENANT_LEAK/);
});

test('MVP QA exercises allowed and denied roles, sensitive column checks, Free tier and integrity', () => {
  assert.equal((sql.match(/SET LOCAL ROLE authenticated;/g) ?? []).length, 2);
  assert.match(sql, /SET LOCAL ROLE anon;/);
  assert.match(sql, /MVP_PRIVILEGE_REGRESSION/);
  assert.match(sql, /MVP_AUTH_TRIGGER_REGRESSION/);
  assert.match(sql, /MVP_ENTITLEMENTS_VIEW_NOT_INVOKER/);
  assert.match(sql, /MVP_PROGRESS_CHECK_MISSING/);
  assert.match(sql, /EXCEPTION WHEN check_violation THEN NULL/);
  assert.match(sql, /public\.levels\)<>1/);
});

test('CI acceptance only runs in no-network disposable PostgreSQL with fail-fast and auto-cleanup', () => {
  assert.match(runner, /GITHUB_ACTIONS:-/);
  assert.match(runner, /GARCILOGA_DISPOSABLE_PG_REHEARSAL:-/);
  assert.match(runner, /docker run -d --rm --network none/);
  assert.match(runner, /trap 'docker rm -f/);
  assert.match(runner, /set -euo pipefail/);
  assert.match(runner, /cat supabase\/local_qa_drafts\/070_mvp_qa_acceptance\.sql/);
  assert.match(runner, /-v ON_ERROR_STOP=1/);
  assert.match(runner, /SET LOCAL garciloga\.qa_ci_disposable='isolated-postgres17'/);
  assert.doesNotMatch(runner, /\bdocker\s+run[^\n]*\s-p\s/i);
});

test('QA workflow runs the new static and dynamic checks on the draft', () => {
  assert.match(workflow, /070_mvp_qa_acceptance\.sql/);
  assert.match(workflow, /tests\/garciloga-mvp-qa-acceptance\.test\.mjs/);
  assert.match(workflow, /node --test tests\/garciloga-mvp-qa-acceptance\.test\.mjs/);
  assert.match(workflow, /bash scripts\/qa-full-foundation-postgres-ci\.sh/);
  assert.match(workflow, /draft\/garciloga-local-qa-windows-20261012/);
});
