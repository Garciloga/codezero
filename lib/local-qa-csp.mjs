/**
 * Permit browser requests to the isolated Windows QA Supabase stack only
 * when ALL the local development invariants hold. No arbitrary origin
 * interpolation from environment variables. Production CSP remains unchanged.
 */
export function localQaConnectSources(env) {
  if (!env || env.NODE_ENV !== 'development' ||
      env.GARCILOGA_LOCAL_QA !== '1' ||
      env.CODEZERO_ENVIRONMENT !== 'sandbox' ||
      env.VERCEL_ENV === 'production' ||
      env.NEXT_PUBLIC_APP_URL !== 'http://127.0.0.1:3000' ||
      env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54321') {
    return '';
  }
  return ' http://127.0.0.1:54321 ws://127.0.0.1:54321';
}
