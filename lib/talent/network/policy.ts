import {integrationEnabled} from '../integration/policy.ts';
import {talentGloballyEnabled, globallyDisabled, type FlagEnv} from '../core/flags.ts';

/** Staff-wide sourcing stays isolated from tenant identities; production requires explicit integration adoption. */
export function networkEnvironmentEnabled(env: FlagEnv): boolean {
  const disabled = globallyDisabled(env);
  return talentGloballyEnabled(env) && env.TALENT_NETWORK_ENABLED === '1'
    && (env.VERCEL_ENV === 'production' ? integrationEnabled(env) : (env.NODE_ENV !== 'production'||integrationEnabled(env)))
    && !disabled.has('talent.core') && !disabled.has('talent.network');
}
