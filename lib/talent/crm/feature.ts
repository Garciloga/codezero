import type { Actor } from './contract.ts';
/** Off unless explicitly enabled after the talent migration is applied and certified. */
export const talentEnabled = (env: Record<string, string | undefined> = process.env) => env.GARCILOGA_TALENT_ENABLED === '1';
/**
 * Local E2E fixture: in-memory store and fixed synthetic actors. Can never be active in a production
 * build or on Vercel, whatever the env flag says.
 */
export const talentFixtureEnabled = (env: Record<string, string | undefined> = process.env) =>
  env.TALENT_E2E_FIXTURE === '1' && env.NODE_ENV !== 'production' && !env.VERCEL && !env.VERCEL_ENV;
export const FIXTURE_COOKIE = 'talent_fixture_actor';
export const FIXTURE_ACTORS: Record<string, Actor> = {
  owner: { id: '00000000-0000-4000-8000-0000000000a1', role: 'owner', accounts: [] },
  recruiter: { id: '00000000-0000-4000-8000-0000000000a2', role: 'recruiter', accounts: [] },
};
