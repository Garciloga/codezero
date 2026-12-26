import test from 'node:test';
import assert from 'node:assert/strict';
import {translationGate} from '../scripts/localization-flag-policy.mjs';
test('branching curriculum is a tracked, unpublished Spanish editorial draft',()=>{
 for(const path of ['lib/draft-branch-scenarios.ts','app/learn/draft-progress/page.tsx','app/components/enterprise/draft-decision-review.tsx'])
  assert.equal(translationGate(path,{}),'warning',path);
 for(const path of ['app/dashboard/page.tsx','app/learn/1/page.tsx','lib/role-training-content.ts'])
  assert.equal(translationGate(path,{}),'error',path);
});
test('internal center is Spanish-only (pending), customer-facing pages and shared components stay blocking',()=>{
 for(const path of ['app/internal/finance/cfdi/page.tsx','app/api/internal/finance/finops/route.ts','lib/command-center.ts','lib/data-contract.ts','app/admin/clients/page.tsx'])assert.equal(translationGate(path,{}),'warning',path);
 for(const path of ['app/components/client-core-panel.tsx','app/(public)/page.tsx','lib/client-core.ts','app/teams/[organizationId]/continuity/page.tsx','app/growth/page.tsx'])assert.equal(translationGate(path,{}),'error',path);
});
