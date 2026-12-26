import {workspaceProductionEnabled} from './workspace-sandbox.ts';
import {enterpriseModularPreviewAllowed} from './enterprise-modular-preview-policy.ts';

/**
 * Manager-scoped quote simulator for production. No write operations,
 * Stripe Checkout, owner approvals or entitlements can be enabled by this flag.
 * Exact production workspace binding is mandatory; defaults OFF.
 */
export function enterpriseModularProductionReadOnlyAllowed(
 env:Record<string,string|undefined>=process.env
):boolean{
 return workspaceProductionEnabled(env) &&
   env.GARCILOGA_ENTERPRISE_MODULAR_READONLY==='1';
}

/** Only the quote viewer and pure preview API use this gate. */
export function enterpriseModularQuoteViewerAllowed(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseModularPreviewAllowed(env) ||
   enterpriseModularProductionReadOnlyAllowed(env);
}
