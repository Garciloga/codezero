import {workspaceSandboxEnabled} from '../../workspace-sandbox.ts';
import {prismaSeasonsFlag} from '../narrative/flags.ts';

/**
 * Disabled by default. Hard-pinned to the Garciloga QA Supabase project.
 * A preview flag or a production env change alone can never activate this.
 */
export function prismaPositionQaEnabled(env:Record<string,string|undefined> = process.env):boolean {
  return env.CODEZERO_PRISMA_POSITIONS_QA === '1' &&
    env.CODEZERO_DETROID === '1' &&
    prismaSeasonsFlag(env) &&
    env.CODEZERO_SANDBOX_PROJECT_REF === 'lfbviwinvgcydgcpfezp' &&
    workspaceSandboxEnabled(env);
}
