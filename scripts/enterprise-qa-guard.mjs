import { pathToFileURL } from 'node:url';

const QA_REF = 'lfbviwinvgcydgcpfezp';
const QA_URL = `https://${QA_REF}.supabase.co`;
// Publishable identifiers are public. Bind this preview to the specific QA key.
const QA_PUBLIC_KEY = 'sb_publishable_ueV-MilksWdQNvoU7SY4aQ_ncIEKyYT';
const PRODUCTION_HOSTS = new Set([
  'codezero-nine.vercel.app',
  'codezero-codezerov1.vercel.app',
  'codezero-git-main-codezerov1.vercel.app',
]);

/** Fail closed: never permit enterprise QA traffic to production or live payments. */
export function assertEnterpriseQaIsolation(env) {
  if (env.VERCEL_ENV !== 'preview') throw Error('ENTERPRISE_QA_PREVIEW_REQUIRED');
  if (env.CODEZERO_ENVIRONMENT !== 'sandbox' || env.CODEZERO_WORKSPACE_SANDBOX !== '1')
    throw Error('ENTERPRISE_QA_SANDBOX_REQUIRED');
  if (env.CODEZERO_SANDBOX_PROJECT_REF !== QA_REF || env.NEXT_PUBLIC_SUPABASE_URL !== QA_URL)
    throw Error('ENTERPRISE_QA_DATABASE_TARGET_REQUIRED');
  if (env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== QA_PUBLIC_KEY)
    throw Error('ENTERPRISE_QA_PUBLIC_KEY_REQUIRED');
  if (!env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_'))
    throw Error('ENTERPRISE_QA_SERVICE_KEY_REQUIRED');
  if (Object.entries(env).some(([name, value]) => value && /^NEXT_PUBLIC_.*(SECRET|SERVICE_ROLE|PRIVATE_KEY|TOKEN)/.test(name)))
    throw Error('ENTERPRISE_QA_PUBLIC_SECRET_EXPOSURE');
  // Payments and emails stay OFF until independently provisioned TEST-only adapters.
  for (const key of ['STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','STRIPE_TEST_SECRET_KEY',
    'STRIPE_TEST_WEBHOOK_SECRET','RESEND_API_KEY','OPENAI_API_KEY']) {
    if (env[key]) throw Error(`ENTERPRISE_QA_UNAPPROVED_CREDENTIAL_${key}`);
  }
  if (env.CODEZERO_WORKSPACE_PRODUCTION === '1' || env.CODEZERO_ROLE_TRAINING_PRODUCTION === '1' ||
      env.GARCILOGA_INTERNAL_CENTER_ENABLED === '1')
    throw Error('ENTERPRISE_QA_PRODUCTION_FEATURE_DISABLED');
  if (env.NEXT_PUBLIC_APP_URL) {
    let u;
    try { u = new URL(env.NEXT_PUBLIC_APP_URL); } catch { throw Error('ENTERPRISE_QA_APP_URL_INVALID'); }
    if (u.protocol !== 'https:' || u.username || u.password || u.port || u.pathname !== '/' ||
        u.search || u.hash || !u.hostname.endsWith('.vercel.app') || PRODUCTION_HOSTS.has(u.hostname))
      throw Error('ENTERPRISE_QA_APP_URL_INVALID');
    if (env.VERCEL_BRANCH_URL && u.hostname !== env.VERCEL_BRANCH_URL)
      throw Error('ENTERPRISE_QA_APP_URL_BRANCH_MISMATCH');
  }
  return { qaProject: QA_REF, mode: 'sandbox', payments: 'disabled', email: 'disabled' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assertEnterpriseQaIsolation(process.env);
  console.log('ENTERPRISE_QA_ISOLATION_OK: sandbox target; live payments and mail disabled');
}
