import 'server-only';
import {enterpriseModularPreviewAllowed} from './enterprise-modular-preview-policy';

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
