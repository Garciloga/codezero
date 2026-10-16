import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const workflow=readFileSync(new URL('../.github/workflows/identity-access-qa.yml',import.meta.url),'utf8');

test('identity CI uses an explicit, isolated push trigger to conserve runner quota',()=>{
  assert.match(workflow,/^on:\n  push:\n    branches:\n      - workstream\/identity-access\n    paths:\n      - docs\/identity-access\/RUN_CI\.trigger\n  workflow_dispatch:$/m);
  assert.match(workflow,/if: github\.ref == 'refs\/heads\/workstream\/identity-access'/);
  assert.doesNotMatch(workflow,/^      - app\/api\/identity-access\/\*\*$/m);
  assert.doesNotMatch(workflow,/pull_request:|^  schedule:/m);
});
test('identity CI contains no write privileges, production credentials or deployments',()=>{
  assert.match(workflow,/^permissions:\n  contents: read$/m);
  assert.doesNotMatch(workflow,/secrets\.|SUPABASE_SERVICE_ROLE_KEY|PRODUCTION_DATABASE_URL|DATABASE_URL|vercel deploy|supabase db push|git push/);
  assert.doesNotMatch(workflow,/environment: production|workflow_run:|schedule:/);
  assert.match(workflow,/^    timeout-minutes: 15$/m);
});
test('identity CI retains reproducible dependencies and database harness',()=>{
  assert.match(workflow,/run: npm ci --ignore-scripts/);
  assert.match(workflow,/run: node --test tests\/identity-\*\.test\.mjs/);
  assert.match(workflow,/run: node scripts\/identity-invitation-db-check\.mjs/);
  assert.match(workflow,/run: npm run typecheck/);
  assert.match(workflow,/run: npm run build/);
});
test('build still uses synthetic placeholder services',()=>{
  assert.match(workflow,/NEXT_PUBLIC_SUPABASE_URL: https:\/\/example\.supabase\.co/);
  assert.match(workflow,/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: sb_publishable_ci_placeholder/);
  assert.match(workflow,/SUPABASE_SECRET_KEY: sb_secret_ci_placeholder/);
  assert.match(workflow,/NEXT_PUBLIC_APP_URL: http:\/\/localhost:3000/);
});
