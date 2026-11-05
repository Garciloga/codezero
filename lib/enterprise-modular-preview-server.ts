import 'server-only';
import {workspaceSandboxEnabled} from './workspace-sandbox';

/**
 * Preview catalog is commercial DRAFT, not an approved public offer.
 * Defaults OFF, including on production even if the PR gets merged.
 * A real public launch must use a separate approved production gate.
 */
export function enterpriseModularPreviewEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return workspaceSandboxEnabled(env) &&
  env.GARCILOGA_ENTERPRISE_MODULAR_PREVIEW==='1';
}
