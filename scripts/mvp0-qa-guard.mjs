import { pathToFileURL } from 'node:url';

export function assertPilotIsolation(env) {
  const expected = 'https://lfbviwinvgcydgcpfezp.supabase.co';
  if (env.VERCEL_ENV !== 'preview') throw new Error('MVP0_PREVIEW_REQUIRED');
  if (env.NEXT_PUBLIC_SUPABASE_URL !== expected) throw new Error('MVP0_QA_TARGET_REQUIRED');
  if (env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== 'sb_publishable_ueV-MilksWdQNvoU7SY4aQ_ncIEKyYT') throw new Error('MVP0_QA_PUBLIC_KEY_REQUIRED');
  if (env.SUPABASE_SECRET_KEY !== 'mvp0-disabled-no-admin-key') throw new Error('MVP0_ADMIN_KEY_MUST_BE_DISABLED');
  for (const key of ['SUPABASE_SERVICE_ROLE_KEY','SUPABASE_SERVICE_KEY','DATABASE_URL','POSTGRES_URL','STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','OPENAI_API_KEY']) {
    if (env[key]) throw new Error('MVP0_UNEXPECTED_PRIVILEGED_CONFIGURATION');
  }
  const app = new URL(env.NEXT_PUBLIC_APP_URL);
  if (app.protocol !== 'https:' || !app.hostname.endsWith('.vercel.app') || app.hostname === 'codezero-nine.vercel.app' || app.hostname === 'codezero-codezerov1.vercel.app' || app.hostname === 'codezero-git-main-codezerov1.vercel.app') throw new Error('MVP0_PREVIEW_APP_URL_REQUIRED');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assertPilotIsolation(process.env);
  console.log('MVP0_QA_ISOLATION_OK');
}
