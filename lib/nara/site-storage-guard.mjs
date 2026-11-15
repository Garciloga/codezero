/**
 * Explicit write boundary for Nara's first learning pilot.
 * This pilot can write ONLY to the existing Garciloga QA Supabase project,
 * never to production or arbitrary third-party instances.
 *
 * Deliberate production promotion requires a separate reviewed code change.
 */
export const NARA_QA_SUPABASE_REF = 'lfbviwinvgcydgcpfezp';

export function approvedSiteLearningStorage(env = process.env) {
  if (env?.GARCILOGA_NARA_SITE_BRAIN_ENABLED !== '1' ||
      env?.VERCEL_ENV === 'production' ||
      typeof env?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== 'string' ||
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.length < 20 ||
      typeof env?.SUPABASE_SECRET_KEY !== 'string' ||
      env.SUPABASE_SECRET_KEY.length < 20) return false;
  try {
    const url = new URL(env?.NEXT_PUBLIC_SUPABASE_URL ?? '');
    return url.protocol === 'https:' &&
      url.hostname === NARA_QA_SUPABASE_REF + '.supabase.co' &&
      !url.username && !url.password && !url.port &&
      (url.pathname === '/' || url.pathname === '') &&
      !url.search && !url.hash;
  } catch {
    return false;
  }
}
