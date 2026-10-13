#!/usr/bin/env node
/**
 * Offline check for the Windows Supabase *local* pilot.
 * It does not connect to Supabase, handle credentials, migrate DB, or certify E2E.
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const ALLOWED_LOCAL_ENV = new Set([
  'GARCILOGA_LOCAL_QA', 'CODEZERO_ENVIRONMENT',
  'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_APP_URL',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY'
]);
const DENIED_ENV = [
  'DATABASE_URL', 'DIRECT_URL', 'SUPABASE_DB_URL',
  'SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF',
  'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET',
  'STRIPE_LIVE_SECRET_KEY', 'STRIPE_LIVE_WEBHOOK_SECRET',
  'STRIPE_TEST_SECRET_KEY'
];
function exactLoopbackOrigin(input, expectedPort) {
  if (typeof input !== 'string' || !input) return false;
  try {
    const url = new URL(input);
    return url.protocol === 'http:' &&
      ['127.0.0.1', 'localhost'].includes(url.hostname) &&
      url.port === String(expectedPort) &&
      url.pathname === '/' && !url.search && !url.hash &&
      !url.username && !url.password && !input.includes('\\');
  } catch { return false; }
}

/** Read only one named section of local TOML; avoid crossing into later sections. */
function tomlSection(text, sectionName) {
  let active = sectionName === '';
  const values = Object.create(null);
  for (const rawLine of (text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    const section = /^\[([^\]]+)\]$/.exec(line);
    if (section) { active = section[1] === sectionName; continue; }
    if (!active || !line || line.startsWith('#')) continue;
    const match = /^([a-z_]+)\s*=\s*(.+)$/.exec(line);
    if (match) values[match[1]] = match[2].trim();
  }
  return values;
}

/** Only local .env.local is read. Never print env or secret material. */
export function parseLocalEnv(raw) {
  const env = Object.create(null);
  for (const sourceLine of raw.split(/\r?\n/)) {
    const line = sourceLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) throw new Error('LOCAL_ENV_INVALID_LINE');
    const [, key, value] = match;
    if (Object.hasOwn(env, key)) throw new Error('LOCAL_ENV_DUPLICATE_KEY');
    env[key] = /^(["'])(.*)\1$/.test(value) ? value.slice(1, -1) : value;
  }
  return env;
}

/** Detect inherited shell variables that Next.js would prefer over .env.local. */
export function hasUnsafeShellOverride(shell, fileEnv) {
  return Object.entries(shell).some(([key, value]) => {
    const relevant = Object.hasOwn(fileEnv, key) || DENIED_ENV.includes(key) ||
      /^(STRIPE_|VERCEL_|NEXT_PUBLIC_VERCEL_|NEXT_PUBLIC_SUPABASE_|SUPABASE_|POSTGRES_|GARCILOGA_PRODUCTION_)/.test(key);
    return relevant && Boolean(value) && value !== fileEnv[key];
  });
}

export function inspectLocalQa(env, configText) {
  const errors = [];
  const warnings = [];
  if (env.GARCILOGA_LOCAL_QA !== '1') errors.push('LOCAL_QA_CONFIRMATION_REQUIRED');
  if (env.CODEZERO_ENVIRONMENT !== 'sandbox') errors.push('SANDBOX_MODE_REQUIRED');
  if (!exactLoopbackOrigin(env.NEXT_PUBLIC_SUPABASE_URL, 54321)) errors.push('SUPABASE_MUST_BE_LOOPBACK_54321');
  if (!exactLoopbackOrigin(env.NEXT_PUBLIC_APP_URL, 3000)) errors.push('APP_MUST_BE_LOOPBACK_3000');
  if (typeof env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== 'string' ||
      !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_')) {
    errors.push('LOCAL_PUBLISHABLE_KEY_REQUIRED');
  }
  const localKey = env.SUPABASE_SECRET_KEY;
  if (typeof localKey !== 'string' ||
      !localKey.startsWith('sb_' + 'se' + 'cret_')) {
    errors.push('LOCAL_SECRET_KEY_REQUIRED');
  }
  if (DENIED_ENV.some(key => Boolean(env[key]))) errors.push('CLOUD_OR_PAYMENT_ENV_DISALLOWED');
  if (Object.keys(env).some(key => !ALLOWED_LOCAL_ENV.has(key))) errors.push('UNEXPECTED_LOCAL_ENV_KEY');
  if (Object.keys(env).some(key => /^(VERCEL_|SUPABASE_SERVICE_ROLE_KEY$|GARCILOGA_PRODUCTION_|GARCILOGA_QA_SUPABASE_REF$)/.test(key) && Boolean(env[key]))) {
    errors.push('REMOTE_OR_PRIVILEGED_ENV_DISALLOWED');
  }
  if (!/^project_id\s*=\s*"codezero-workspace-sandbox"/m.test(configText ?? '')) {
    errors.push('LOCAL_PROJECT_CONFIG_REQUIRED');
  }
  const auth = tomlSection(configText, 'auth');
  const mail = tomlSection(configText, 'inbucket');
  const migrations = tomlSection(configText, 'db.migrations');
  if (auth.site_url !== '"http://127.0.0.1:3000"') errors.push('LOCAL_AUTH_SITE_URL_REQUIRED');
  const approvedRedirects = [
    'http://127.0.0.1:3000/auth/invite**',
    'http://127.0.0.1:3000/inicio',
    'http://127.0.0.1:3000/login',
    'http://127.0.0.1:3000/reset-password',
    'http://localhost:3000/reset-password'
  ];
  let redirects = [];
  try { redirects = JSON.parse(auth.additional_redirect_urls ?? '[]'); } catch { /* deny malformed config */ }
  if (!Array.isArray(redirects) || redirects.length !== approvedRedirects.length ||
      new Set(redirects).size !== approvedRedirects.length ||
      redirects.some(url => !approvedRedirects.includes(url))) {
    errors.push('AUTH_REDIRECT_ALLOWLIST_REQUIRED');
  }
  if (mail.enabled !== 'true' || mail.port !== '54324' ||
      tomlSection(configText, 'local_smtp').enabled === 'true') {
    errors.push('LOCAL_INBUCKET_REQUIRED');
  }
  // Original MVP baseline not reconstructed. Never enable automatic migrations
  // or mark learning or tenant acceptance ready.
  const migrationConfig = migrations.enabled === 'false';
  if (!migrationConfig) errors.push('LOCAL_MIGRATIONS_MUST_STAY_DISABLED');
  if (migrationConfig) warnings.push('MVP_BASELINE_UNAVAILABLE_LEARNING_AND_TENANTS_BLOCKED');
  return {
    safe_to_prepare_auth_locally: errors.length === 0,
    learning_and_tenant_e2e_ready: false,
    e2e_certified: false,
    production_approved: false,
    error_codes: [...new Set(errors)],
    warning_codes: warnings
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const root = fileURLToPath(new URL('..', import.meta.url));
    // Next.js merges other env files. Stop if the checkout might silently
    // inject cloud credentials from another env file.
    for (const filename of ['.env', '.env.development', '.env.development.local', '.env.production', '.env.production.local', '.env.test', '.env.test.local']) {
      if (existsSync(resolve(root, filename))) throw new Error('CONFLICTING_ENV_FILE');
    }
    const env = parseLocalEnv(readFileSync(resolve(root, '.env.local'), 'utf8'));
    if (hasUnsafeShellOverride(process.env, env)) throw new Error('SHELL_ENV_OVERRIDE');
    const config = readFileSync(resolve(root, 'supabase/config.toml'), 'utf8');
    const report = inspectLocalQa(env, config);
    console.log(JSON.stringify(report, null, 2));
    if (!report.safe_to_prepare_auth_locally) process.exitCode = 2;
  } catch (error) {
    const code = error?.message === 'LOCAL_ENV_DUPLICATE_KEY' ? 'LOCAL_ENV_DUPLICATE_KEY' :
      error?.message === 'LOCAL_ENV_INVALID_LINE' ? 'LOCAL_ENV_INVALID_LINE' :
      error?.message === 'CONFLICTING_ENV_FILE' ? 'CONFLICTING_ENV_FILE' :
      error?.message === 'SHELL_ENV_OVERRIDE' ? 'SHELL_ENV_OVERRIDE' : 'MISSING_OR_UNREADABLE_LOCAL_CONFIG';
    console.log(JSON.stringify({ safe_to_prepare_auth_locally: false, error_codes: [code], e2e_certified: false, production_approved: false }));
    process.exitCode = 2;
  }
}
