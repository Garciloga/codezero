import 'server-only';
import {enterpriseQuotePersistenceEnabled} from './enterprise-quote-persistence-server';
import {enterpriseQuoteReviewEnabled} from './enterprise-quote-owner-review-server';

/**
 * Phase 12. Explicit sandbox-only decision switch; ALL predicates must hold.
 * Read-only administration and quote preview do not imply write permission.
 * This is not an approved price, an invoice or a license activation.
 */
export function enterpriseQuoteOwnerActionsEnabled(
 env:Record<string,string|undefined>=process.env
):boolean{
 return enterpriseQuotePersistenceEnabled(env) &&
   enterpriseQuoteReviewEnabled(env) &&
   env.GARCILOGA_ENTERPRISE_QUOTE_OWNER_ACTIONS==='1';
}
