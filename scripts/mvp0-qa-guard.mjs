import { pathToFileURL } from 'node:url';

export function assertPilotIsolation(env) {
  const expected = 'https://lfbviwinvgcydgcpfezp.supabase.co';
  if (env.VERCEL_ENV !== 'preview') throw new Error('MVP0_PREVIEW_REQUIRED');
  if (env.NEXT_PUBLIC_SUPABASE_URL !== expected) throw new Error('MVP0_QA_TARGET_REQUIRED');
  if (env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== 'sb_publishable_ueV-MilksWdQNvoU7SY4aQ_ncIEKyYT') throw new Error('MVP0_QA_PUBLIC_KEY_REQUIRED');
  if (env.SUPABASE_SECRET_KEY !== 'mvp0-disabled-no-admin-key') throw new Error('MVP0_ADMIN_KEY_MUST_BE_DISABLED');
  const privileged = new Set(['SUPABASE_SERVICE_ROLE_KEY','SUPABASE_SERVICE_KEY','DATABASE_URL','POSTGRES_URL','POSTGRES_PRISMA_URL','POSTGRES_URL_NON_POOLING','STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','OPENAI_API_KEY','RESEND_API_KEY']);
  for (const [key, value] of Object.entries(env)) {
    const serverKey = key.replace(/^NEXT_PUBLIC_/, '');
    if (value && (privileged.has(serverKey) || (key === 'NEXT_PUBLIC_SUPABASE_SECRET_KEY'))) throw new Error('MVP0_UNEXPECTED_PRIVILEGED_CONFIGURATION');
  }
  let app;
  try { app = new URL(env.NEXT_PUBLIC_APP_URL); }
  catch { throw new Error('MVP0_PREVIEW_APP_URL_REQUIRED'); }
  if (app.protocol !== 'https:' || app.username || app.password || app.port || app.pathname !== '/' || app.search || app.hash || !app.hostname.endsWith('.vercel.app') || app.hostname === 'codezero-nine.vercel.app' || app.hostname === 'codezero-codezerov1.vercel.app' || app.hostname === 'codezero-git-main-codezerov1.vercel.app') throw new Error('MVP0_PREVIEW_APP_URL_REQUIRED');
  if (env.VERCEL_BRANCH_URL && app.hostname !== env.VERCEL_BRANCH_URL) throw new Error('MVP0_PREVIEW_BRANCH_URL_MISMATCH');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assertPilotIsolation(process.env);
  console.log('MVP0_QA_ISOLATION_OK');
}
