import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Release freeze checks are deliberately static. They run in CI without production
// credentials and protect the agreed single-launch plan. They are NOT functional QA.
const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

test('internal finance and staff stay disabled unless explicitly enabled on the server', () => {
  const flag = read('lib/internal-feature.ts');
  const home = read('app/internal/page.tsx');
  const finance = read('app/internal/finance/page.tsx');
  const financeApi = read('app/api/internal/finance/entries/route.ts');
  assert.match(flag, /process\.env\.GARCILOGA_INTERNAL_CENTER_ENABLED\s*===\s*['"]1['"]/);
  assert.match(home, /if\s*\(!internalCenterEnabled\(\)\)\s*notFound\(\)/);
  // Since #168 the finance page opens with its own flag or the internal-center flag; both must be explicit.
  assert.match(finance, /if\s*\(!financeEnabled\(\)\)\s*notFound\(\)/);
  assert.match(read('lib/finance-access.ts'), /financeEnabled=\(\)=>process\.env\.GARCILOGA_FINANCE_ENABLED==='1'\|\|process\.env\.GARCILOGA_INTERNAL_CENTER_ENABLED==='1'/);
  assert.match(financeApi, /if\s*\(!financeEnabled\(\)\)\s*return\s+Response\.json\(\{error:['"]NOT_FOUND['"]\},\{status:404\}\)/);
  assert.match(financeApi, /financeSession\(['"]finance\.write['"]\)/);
});

test('draft assignments reject production and the connected Supabase production project', () => {
  const sandbox = read('lib/workspace-sandbox.ts');
  const policy = read('lib/draft-course-assignment-policy.ts');
  const route = read('app/api/teams/course-assign/route.ts');
  assert.match(sandbox, /env\.VERCEL_ENV\s*===\s*['"]production['"]/);
  assert.match(sandbox, /ref\s*!==\s*PRODUCTION_REF/);
  assert.match(sandbox, /env\.CODEZERO_ENVIRONMENT\s*!==\s*['"]sandbox['"]/);
  assert.match(policy, /workspaceSandboxEnabled\(env\)/);
  assert.match(route, /!draftCoursesActive\(\)/);
  assert.match(policy, /GARCILOGA_DRAFT_COURSES_PRODUCTION==="1" && workspaceProductionEnabled\(env\)/);
  assert.match(route, /status:404/);
});

test('finance/RBAC drafts cannot become deployable migrations accidentally', () => {
  const migrations = readdirSync(new URL('supabase/migrations/', root));
  const unsafe = migrations.filter(f => /internal_rbac_finance_mx_draft|finance_obligation_tracking_draft|internal_staff_multirole_draft|staff_atomic_actions_draft|finance.*draft/i.test(f));
  assert.deepEqual(unsafe, [], 'internal finance SQL must remain outside the production migrations directory');
  assert.match(read('docs/operations/drafts/INTEGRATED_RELEASE_GATES_20261011.md'), /un solo lanzamiento coordinado/);
});

test('RLS read policy consolidation stays isolated, with drift detection and no new grants', () => {
  const sql = read('docs/operations/drafts/20261011_merge_submission_read_policies.sql');
  assert.match(sql, /SUBMISSION_READ_POLICY_DRIFT/);
  assert.match(sql, /CREATE POLICY submission_read/);
  assert.match(sql, /DROP POLICY training_submission_read/);
  assert.doesNotMatch(sql, /\b(?:GRANT|REVOKE|DISABLE ROW LEVEL SECURITY)\b/i);
  const migrations = readdirSync(new URL('supabase/migrations/', root));
  assert.equal(migrations.some(f => /merge_submission_read|submission_read_policy/i.test(f)), false);
});
