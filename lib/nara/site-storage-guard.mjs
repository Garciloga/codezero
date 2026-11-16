/**
 * Explicit write boundary for Nara's public-site knowledge index.
 * - Preview/development: ONLY the Garciloga QA Supabase project.
 * - Production: ONLY the Garciloga production Supabase project, and only with
 *   the separate, explicit GARCILOGA_NARA_SITE_BRAIN_PRODUCTION=1 approval.
 * Never arbitrary third-party instances. The index holds public pages only.
 */
export const NARA_QA_SUPABASE_REF = 'lfbviwinvgcydgcpfezp';
export const NARA_PRODUCTION_SUPABASE_REF = 'kwfzhpapvpdatdfwhouf';

export function approvedSiteLearningStorage(env = process.env) {
  if (env?.GARCILOGA_NARA_SITE_BRAIN_ENABLED !== '1' ||
      typeof env?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== 'string' ||
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.length < 20 ||
      typeof env?.SUPABASE_SECRET_KEY !== 'string' ||
      env.SUPABASE_SECRET_KEY.length < 20) return false;
  const production = env?.VERCEL_ENV === 'production';
  if (production && env?.GARCILOGA_NARA_SITE_BRAIN_PRODUCTION !== '1') return false;
  const ref = production ? NARA_PRODUCTION_SUPABASE_REF : NARA_QA_SUPABASE_REF;
  try {
    const url = new URL(env?.NEXT_PUBLIC_SUPABASE_URL ?? '');
    return url.protocol === 'https:' &&
      url.hostname === ref + '.supabase.co' &&
      !url.username && !url.password && !url.port &&
      (url.pathname === '/' || url.pathname === '') &&
      !url.search && !url.hash;
  } catch {
    return false;
  }
}
