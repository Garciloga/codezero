import 'server-only';
import {createAdminSupabase} from './admin';
import {isUuid} from './workspace-sandbox';
import {enterpriseQuoteReviewEnabled,reviewOwnerDetail} from './enterprise-quote-owner-review-server';
import {reconcileEnterpriseModularRights,type ModularContractReconciliation} from './enterprise-modular-contract-reconciliation.ts';
import {type EnterpriseQuoteRequest} from './enterprise-modular-pricing-proposal.ts';
import {auditEnterpriseLegacyBilling} from './enterprise-modular-legacy-audit-server';

/** Verified platform owner and quote amount are checked before any scoped read. */
export async function readEnterpriseOwnerContractReconciliation(
 quoteId:string
):Promise<(ModularContractReconciliation&{legacyBillingReasons:readonly string[];requiresLegacyReview:boolean})|null>{
 if(!enterpriseQuoteReviewEnabled())return null;
 if(!isUuid(quoteId))throw Error('RECONCILIATION_INVALID_QUOTE');
 const detail=await reviewOwnerDetail(quoteId);
 if(!detail||!detail.amountVerified)return null;
 const organizationId=detail.quote.organizationId;
 const admin=createAdminSupabase();
 const [revision,existing]=await Promise.all([
  admin.from('enterprise_modular_quote_revisions')
   .select('request_snapshot').eq('quote_id',quoteId)
   .eq('organization_id',organizationId)
   .eq('revision',detail.quote.revision).maybeSingle(),
  admin.from('organization_module_entitlements')
   .select('entitlement_key,active,valid_until,seat_limit,sources')
   .eq('organization_id',organizationId).limit(101)
 ]);
 if(revision.error||existing.error||!revision.data||(existing.data?.length??0)>100)
  throw Error('RECONCILIATION_READ_UNAVAILABLE');
 const rights=(existing.data??[]).map(row=>({
  entitlementKey:row.entitlement_key,
  active:row.active,
  validUntilEpochMs:Date.parse(row.valid_until),
  seats:row.seat_limit,
  sources:row.sources
 }));
 const legacy=await auditEnterpriseLegacyBilling(organizationId);
 const draft=reconcileEnterpriseModularRights({
  organizationId,request:revision.data.request_snapshot as EnterpriseQuoteRequest,
  existingRights:rights,nowEpochMs:Date.now()
 });
 return {
  ...draft,legacyBillingReasons:legacy.reasons,
  requiresLegacyReview:legacy.requiresOwnerReview
 };
}
