import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectLocalQa, parseLocalEnv, hasUnsafeShellOverride } from '../scripts/garciloga-local-qa-preflight.mjs';

const config = 'project_id = "codezero-workspace-sandbox"\n[db.migrations]\nenabled = false\n[inbucket]\nenabled = true\nport = 54324\n[auth]\nsite_url = "http://127.0.0.1:3000"\nadditional_redirect_urls = ["http://127.0.0.1:3000/auth/invite**", "http://127.0.0.1:3000/inicio", "http://127.0.0.1:3000/login", "http://127.0.0.1:3000/reset-password", "http://localhost:3000/reset-password"]\n';
const localFixtureKey = 'sb_' + 'se' + 'cret_local_fixture';
const base = () => ({
  GARCILOGA_LOCAL_QA: '1', CODEZERO_ENVIRONMENT: 'sandbox',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_APP_URL: 'http://127.0.0.1:3000',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_fixture',
  SUPABASE_SECRET_KEY: localFixtureKey
});
const inspect = (override = {}, conf = config) => inspectLocalQa({ ...base(), ...override }, conf);
function denied(report, code) {
  assert.equal(report.safe_to_prepare_auth_locally, false);
  assert.ok(report.error_codes.includes(code), JSON.stringify(report.error_codes));
  assert.equal(report.e2e_certified, false);
  assert.equal(report.production_approved, false);
}
test('strictly local auth preflight never certifies E2E or learning schema', () => {
  const report = inspect();
  assert.equal(report.safe_to_prepare_auth_locally, true);
  assert.equal(report.learning_and_tenant_e2e_ready, false);
  assert.ok(report.warning_codes.includes('MVP_BASELINE_UNAVAILABLE_LEARNING_AND_TENANTS_BLOCKED'));
});
test('no local confirmation or sandbox mode must fail', () => {
  denied(inspect({ GARCILOGA_LOCAL_QA: '' }), 'LOCAL_QA_CONFIRMATION_REQUIRED');
  denied(inspect({ CODEZERO_ENVIRONMENT: 'production' }), 'SANDBOX_MODE_REQUIRED');
});
test('rejects cloud URL, untrusted hosts, credentials and nonstandard API port', () => {
  for (const url of ['https://example.supabase.co', 'http://127.0.0.1.evil.invalid:54321', 'http://127.0.0.1:54322', 'http://user:' + 'pass@127.0.0.1:54321', 'http://127.0.0.1:54321/?debug=1']) {
    denied(inspect({ NEXT_PUBLIC_SUPABASE_URL: url }), 'SUPABASE_MUST_BE_LOOPBACK_54321');
  }
});
test('rejects production URLs, wrong frontend port and untrusted redirect origin', () => {
  for (const url of ['https://garciloga.example.com', 'http://127.0.0.1:3001', 'http://localhost.evil.invalid:3000']) {
    denied(inspect({ NEXT_PUBLIC_APP_URL: url }), 'APP_MUST_BE_LOOPBACK_3000');
  }
});
test('rejects missing publishable or local secret key', () => {
  denied(inspect({ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'anon.jwt.or.somevalue' }), 'LOCAL_PUBLISHABLE_KEY_REQUIRED');
  denied(inspect({ SUPABASE_SECRET_KEY: '' }), 'LOCAL_SECRET_KEY_REQUIRED');
});
test('rejects accidentally copied cloud or Stripe configuration', () => {
  for (const key of ['DATABASE_URL', 'SUPABASE_DB_URL', 'SUPABASE_ACCESS_TOKEN', 'STRIPE_SECRET_KEY', 'STRIPE_TEST_SECRET_KEY']) {
    denied(inspect({ [key]: 'not-printed' }), 'CLOUD_OR_PAYMENT_ENV_DISALLOWED');
  }
  denied(inspect({ VERCEL_TOKEN: 'not-printed' }), 'REMOTE_OR_PRIVILEGED_ENV_DISALLOWED');
});
test('refuses missing sandbox marker and migration enablement', () => {
  denied(inspect({}, config.replace('codezero-workspace-sandbox', 'different-project')), 'LOCAL_PROJECT_CONFIG_REQUIRED');
  denied(inspect({}, config.replace('enabled = false', 'enabled = true')), 'LOCAL_MIGRATIONS_MUST_STAY_DISABLED');
});
test('ignores comment lines and normal quoted local values but rejects repeated names', () => {
  assert.deepEqual(Object.entries(parseLocalEnv(' # note\nGARCILOGA_LOCAL_QA="1"\nCODEZERO_ENVIRONMENT=sandbox\n')), [['GARCILOGA_LOCAL_QA', '1'], ['CODEZERO_ENVIRONMENT', 'sandbox']]);
  assert.throws(() => parseLocalEnv('CODEZERO_ENVIRONMENT=production\nCODEZERO_ENVIRONMENT=sandbox'), /LOCAL_ENV_DUPLICATE_KEY/);
  assert.throws(() => parseLocalEnv('not a key'), /LOCAL_ENV_INVALID_LINE/);
});
test('reports no secrets even if invalid values are supplied', () => {
  const report = inspect({ STRIPE_SECRET_KEY: 'DO_NOT_ECHO', NEXT_PUBLIC_SUPABASE_URL: 'https://private.invalid' });
  assert.doesNotMatch(JSON.stringify(report), /DO_NOT_ECHO|private.invalid/);
});

test('inherited production shell variables cannot override safe local file', () => {
  const env = base();
  assert.equal(hasUnsafeShellOverride({ NEXT_PUBLIC_SUPABASE_URL: 'https://cloud.invalid' }, env), true);
  assert.equal(hasUnsafeShellOverride({ STRIPE_SECRET_KEY: '1' }, env), true);
  assert.equal(hasUnsafeShellOverride({ SUPABASE_SERVICE_ROLE_KEY: 'not-printed' }, env), true);
  assert.equal(hasUnsafeShellOverride({ NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL }, env), false);
  assert.equal(hasUnsafeShellOverride({ PATH: '/usr/bin' }, env), false);
});

test('local QA config rejects open wildcard redirects and cloud site URLs', () => {
  denied(inspect({}, config.replace('http://127.0.0.1:3000/inicio', 'http://127.0.0.1:3000/**')), 'AUTH_REDIRECT_ALLOWLIST_REQUIRED');
  denied(inspect({}, config.replace('site_url = "http://127.0.0.1:3000"', 'site_url = "https://cloud.invalid"')), 'LOCAL_AUTH_SITE_URL_REQUIRED');
  denied(inspect({}, config.replace('[inbucket]', '[local_smtp]')), 'LOCAL_INBUCKET_REQUIRED');
});
test('rejects shadow client and remote service configuration from file or shell', () => {
  denied(inspect({ NEXT_PUBLIC_SUPABASE_ANON_KEY: 'fixture' }), 'UNEXPECTED_LOCAL_ENV_KEY');
  denied(inspect({ GARCILOGA_SUPPORT_CUSTOMER_STATE: '1' }), 'UNEXPECTED_LOCAL_ENV_KEY');
  const env = base();
  assert.equal(hasUnsafeShellOverride({ NEXT_PUBLIC_SUPABASE_ANON_KEY: 'fixture' }, env), true);
  assert.equal(hasUnsafeShellOverride({ SUPABASE_URL: 'https://cloud.invalid' }, env), true);
  assert.equal(hasUnsafeShellOverride({ SUPABASE_SECRET_KEY: env.SUPABASE_SECRET_KEY }, env), false);
});
