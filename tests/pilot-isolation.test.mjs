import test from 'node:test';
import assert from 'node:assert/strict';
import {assertPilotIsolation} from '../scripts/mvp0-qa-guard.mjs';

const safe = () => ({
  VERCEL_ENV: 'preview',
  NEXT_PUBLIC_SUPABASE_URL: 'https://lfbviwinvgcydgcpfezp.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_ueV-MilksWdQNvoU7SY4aQ_ncIEKyYT',
  SUPABASE_SECRET_KEY: 'mvp0-disabled-no-admin-key',
  NEXT_PUBLIC_APP_URL: 'https://codezero-qa-example.vercel.app',
});
test('QA preview accepts the public QA configuration without privileged credentials', () => {
  assert.doesNotThrow(() => assertPilotIsolation(safe()));
});
test('QA guard rejects privileged aliases and public-prefixed secrets without printing their value', () => {
  for (const key of ['SUPABASE_SERVICE_ROLE_KEY', 'NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY', 'NEXT_PUBLIC_SUPABASE_SECRET_KEY', 'RESEND_API_KEY', 'STRIPE_SECRET_KEY', 'NEXT_PUBLIC_STRIPE_SECRET_KEY', 'POSTGRES_PRISMA_URL', 'POSTGRES_URL_NON_POOLING']) {
    assert.throws(() => assertPilotIsolation({...safe(), [key]: 'sensitive-test-value'}), error => {
      assert.ok(!error.message.includes('sensitive-test-value'));
      return error.message === 'MVP0_UNEXPECTED_PRIVILEGED_CONFIGURATION';
    }, key);
  }
});
test('application URL must be an HTTPS origin without credentials, path, query, fragment or port', () => {
  for (const url of ['https://actor:credential@codezero-qa-example.vercel.app', 'https://codezero-qa-example.vercel.app/other', 'https://codezero-qa-example.vercel.app?code=private', 'https://codezero-qa-example.vercel.app#private', 'https://codezero-qa-example.vercel.app:444', 'https://codezero-qa-example.vercel.app.evil.test', 'http://codezero-qa-example.vercel.app']) {
    assert.throws(() => assertPilotIsolation({...safe(), NEXT_PUBLIC_APP_URL:url}), /MVP0_PREVIEW_APP_URL_REQUIRED/);
  }
});
test('missing and malformed URL fail with a sanitized configuration error', () => {
  for (const url of [undefined, '', 'not-a-url']) {
    assert.throws(() => assertPilotIsolation({...safe(), NEXT_PUBLIC_APP_URL:url}), /MVP0_PREVIEW_APP_URL_REQUIRED/);
  }
});
test('production mode, project, key and production aliases remain denied', () => {
  for (const override of [{VERCEL_ENV:'production'}, {NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'}, {NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'different-public-key'}, {SUPABASE_SECRET_KEY:'different-secret'}]) {
    assert.throws(() => assertPilotIsolation({...safe(), ...override}));
  }
  for (const host of ['codezero-nine.vercel.app', 'codezero-codezerov1.vercel.app', 'codezero-git-main-codezerov1.vercel.app']) {
    assert.throws(() => assertPilotIsolation({...safe(), NEXT_PUBLIC_APP_URL:`https://${host}`}));
  }
});

test('Vercel branch alias must match the configured callback origin', () => {
  const branch = 'codezero-git-qa-training-codezerov1.vercel.app';
  assert.doesNotThrow(() => assertPilotIsolation({
    ...safe(), VERCEL_BRANCH_URL:branch, NEXT_PUBLIC_APP_URL:'https://' + branch,
  }));
  for (const candidate of [
    'https://codezero-qa-example.vercel.app',
    'https://codezero-codezerov1.vercel.app',
    'https://codezero-git-other-branch-codezerov1.vercel.app',
  ]) {
    assert.throws(
      () => assertPilotIsolation({...safe(), VERCEL_BRANCH_URL:branch, NEXT_PUBLIC_APP_URL:candidate}),
      /MVP0_PREVIEW_BRANCH_URL_MISMATCH|MVP0_PREVIEW_APP_URL_REQUIRED/,
    );
  }
});
