import {integrationEnabled} from '../integration/policy.ts';
import {talentGloballyEnabled, globallyDisabled, type FlagEnv} from '../core/flags.ts';

/** The staff-wide sourcing pool is isolated from tenant Talent identities.
 * Do not expose it in production before its identity/consent bridge is certified. */
export function networkEnvironmentEnabled(env: FlagEnv): boolean {
  const disabled = globallyDisabled(env);
  return talentGloballyEnabled(env) && env.TALENT_NETWORK_ENABLED === '1'
    && env.VERCEL_ENV !== 'production' && (env.NODE_ENV !== 'production'||integrationEnabled(env))
    && !disabled.has('talent.core') && !disabled.has('talent.network');
}
