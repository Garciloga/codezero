import 'server-only';
import {enterpriseModularPreviewAllowed} from './enterprise-modular-preview-policy';
import {enterpriseModularQuoteViewerAllowed} from './enterprise-modular-readonly-policy';

/**
 * Preview catalog is commercial DRAFT, not an approved public offer.
 * Defaults OFF, including on production even if the PR gets merged.
 * A real public launch must use a separate approved production gate.
 */
export function enterpriseModularPreviewEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseModularPreviewAllowed(env);
}

/** Preview in QA or an explicitly enabled, strictly read-only production quote viewer. */
export function enterpriseModularQuoteViewerEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseModularQuoteViewerAllowed(env);
}
