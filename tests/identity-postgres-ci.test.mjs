import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const yaml=readFileSync(new URL('../.github/workflows/identity-access-qa.yml',import.meta.url),'utf8');
test('real PostgreSQL integration job remains confined to the isolated identity branch',()=>{
  assert.match(yaml,/identity-postgres-concurrency:\s*\n    if: github\.ref == 'refs\/heads\/workstream\/identity-access'/);
  assert.match(yaml,/^    timeout-minutes: 10$/m);
  assert.match(yaml,/^  push:\n    branches:\n      - workstream\/identity-access\n    paths:\n      - docs\/identity-access\/RUN_CI\.trigger$/m);
  assert.doesNotMatch(yaml,/^      - main$/m);
});
test('ephemeral PostgreSQL service uses local synthetic database and deterministic network port',()=>{
  assert.match(yaml,/image: postgres:16/);
  assert.match(yaml,/POSTGRES_USER: identity_access_ci/);
  assert.match(yaml,/POSTGRES_DB: identity_access_ci/);
  assert.match(yaml,/55432:5432/);
  assert.match(yaml,/PGHOST: 127\.0\.0\.1/);
  assert.match(yaml,/IDENTITY_LOCAL_POSTGRES: '1'/);
  assert.match(yaml,/run: node scripts\/identity-invitation-concurrency-check\.mjs/);
});
test('new CI job does not use secrets, mutate Supabase cloud, or deploy production',()=>{
  assert.match(yaml,/^permissions:\n  contents: read$/m);
  assert.doesNotMatch(yaml,/secrets\.|DATABASE_URL|supabase db push|vercel deploy|production:/);
  assert.match(yaml,/run: node scripts\/identity-invitation-db-check\.mjs/);
});
