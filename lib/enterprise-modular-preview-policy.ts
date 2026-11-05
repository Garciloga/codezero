import {workspaceSandboxEnabled} from './workspace-sandbox.ts';

/** Pure policy, independently testable without a Next.js server context. */
export function enterpriseModularPreviewAllowed(
 env:Record<string,string|undefined>
):boolean{
 return workspaceSandboxEnabled(env) &&
  env.GARCILOGA_ENTERPRISE_MODULAR_PREVIEW==='1';
}
