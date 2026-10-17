import test from 'node:test';
import assert from 'node:assert/strict';
import { assertEnterpriseQaIsolation } from '../scripts/enterprise-qa-guard.mjs';

const valid = () => ({
  VERCEL_ENV: 'preview',
  CODEZERO_ENVIRONMENT: 'sandbox',
  CODEZERO_WORKSPACE_SANDBOX: '1',
  CODEZERO_SANDBOX_PROJECT_REF: 'lfbviwinvgcydgcpfezp',
  NEXT_PUBLIC_SUPABASE_URL: 'https://lfbviwinvgcydgcpfezp.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_ueV-MilksWdQNvoU7SY4aQ_ncIEKyYT',
  SUPABASE_SECRET_KEY: ['sb','secret','qa_fixture_not_a_real_credential'].join('_'),
});
test('QA preflight accepts its isolated preview fixture', () => {
  assert.equal(assertEnterpriseQaIsolation(valid()).qaProject, 'lfbviwinvgcydgcpfezp');
});
const checks = [
  ['production deployment', { VERCEL_ENV: 'production' }],
  ['production database', { NEXT_PUBLIC_SUPABASE_URL: 'https://kwfzhpapvpdatdfwhouf.supabase.co' }],
  ['missing sandbox', { CODEZERO_WORKSPACE_SANDBOX: '0' }],
  ['wrong QA project', { CODEZERO_SANDBOX_PROJECT_REF: 'kwfzhpapvpdatdfwhouf' }],
  ['wrong publishable key', { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_wrong' }],
  ['unconfigured service key', { SUPABASE_SECRET_KEY: 'dummy' }],
  ['public service key', { NEXT_PUBLIC_SUPABASE_SECRET_KEY: 'should-not-appear' }],
  ['Stripe Live secret', { STRIPE_SECRET_KEY: ['sk','live','never_allowed'].join('_') }],
  ['Stripe Test while unapproved', { STRIPE_TEST_SECRET_KEY: ['sk','test','not_yet'].join('_') }],
  ['email credentials while unapproved', { RESEND_API_KEY: 're_dummy' }],
  ['production feature flag', { CODEZERO_WORKSPACE_PRODUCTION: '1' }],
  ['production alias', { NEXT_PUBLIC_APP_URL: 'https://codezero-nine.vercel.app' }],
  ['http QA preview', { NEXT_PUBLIC_APP_URL: 'http://qa-demo.vercel.app' }],
  ['wrong preview hostname', { NEXT_PUBLIC_APP_URL: 'https://preview.vercel.app', VERCEL_BRANCH_URL: 'another.vercel.app' }],
];
for (const [name, changes] of checks) {
  test(`QA preflight rejects ${name}`, () => {
    assert.throws(() => assertEnterpriseQaIsolation({ ...valid(), ...changes }), /ENTERPRISE_QA_/);
  });
}
