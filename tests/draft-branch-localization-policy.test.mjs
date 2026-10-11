import test from 'node:test';
import assert from 'node:assert/strict';
import {translationGate} from '../scripts/localization-flag-policy.mjs';
test('branching curriculum is a tracked, unpublished Spanish editorial draft',()=>{
 for(const path of ['lib/draft-branch-scenarios.ts','app/learn/draft-progress/page.tsx','app/components/enterprise/draft-decision-review.tsx'])
  assert.equal(translationGate(path,{}),'warning',path);
 for(const path of ['app/dashboard/page.tsx','app/learn/1/page.tsx','lib/role-training-content.ts'])
  assert.equal(translationGate(path,{}),'error',path);
});
