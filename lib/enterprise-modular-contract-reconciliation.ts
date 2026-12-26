/**
 * Enterprise modular paid entitlement reconciliation (Phase 17).
 *
 * THIS IS A DETERMINISTIC REVIEW PLAN, NOT AN AUTHORIZATION SOURCE.
 * The existing organization_module_entitlements / RLS and commercial
 * subscription ledger remain authoritative; no TEST invoice can grant
 * access here. Existing customer rights are never silently replaced.
 */
import {catalogItem} from './commercial-catalog.ts';
import {quoteEnterpriseProposal,type EnterpriseQuoteRequest,type EnterpriseModuleKey} from './enterprise-modular-pricing-proposal.ts';
import {proposalModuleDetails} from './enterprise-feature-mapping-proposal.ts';

export type ExistingPaidRight={
 entitlementKey:string;
 active:boolean;
 validUntilEpochMs:number;
 seats:number;
 sources:readonly string[];
};
export type EntitlementCandidate={
 sourceModule:'base'|EnterpriseModuleKey;
 existingCatalogKey:string|null;
 entitlementKeys:readonly string[];
 certified:boolean;
 reasons:readonly string[];
};
export type ModularContractReconciliation={
 organizationId:string;
 quoteVersion:string;
 seats:number;
 annualPretaxCents:number;
 candidates:readonly EntitlementCandidate[];
 preservedEntitlements:readonly string[];
 missingCommercialMappings:readonly string[];
 blockers:readonly string[];
 canActivate:false;
 changesLegacyContract:false;
 writesEntitlements:false;
};

const validUuid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s);

/**
 * Existing contract mappings are partial, never an automatic "ready" badge.
 * In particular, enterprise base and Time Tracking already have contract
 * sources but do not certify an entire newly proposed bundle.
 */
export function reconcileEnterpriseModularRights(args:{
 organizationId:string;
 request:EnterpriseQuoteRequest;
 existingRights:readonly ExistingPaidRight[];
 nowEpochMs:number;
}):ModularContractReconciliation{
 if(!validUuid(args.organizationId))throw Error('RECONCILIATION_INVALID_ORG');
 if(!Number.isSafeInteger(args.nowEpochMs)||args.nowEpochMs<=0)
  throw Error('RECONCILIATION_INVALID_TIME');
 const quote=quoteEnterpriseProposal(args.request);
 const seen=new Set<string>();
 const preserved:string[]=[];
 for(const r of args.existingRights){
  if(!r.entitlementKey||seen.has(r.entitlementKey)||
     !Number.isSafeInteger(r.validUntilEpochMs)||
     !Number.isSafeInteger(r.seats)||r.seats<0||
     !Array.isArray(r.sources))
   throw Error('RECONCILIATION_EXISTING_RIGHTS_INVALID');
  seen.add(r.entitlementKey);
  if(r.active&&r.validUntilEpochMs>args.nowEpochMs)preserved.push(r.entitlementKey);
 }
 const baseCatalog=quote.base==='enterprise'?catalogItem('plan_enterprise'):null;
 const candidates:EntitlementCandidate[]=[{
  sourceModule:'base',
  existingCatalogKey:baseCatalog?.key??null,
  entitlementKeys:baseCatalog?.entitlements??[],
  certified:false,
  reasons:quote.base==='enterprise'
   ?['ENTERPRISE_CONTRACT_PRICE_NOT_APPROVED','BASE_CONTRACT_TERMS_NOT_RECONCILED']
   :['BASE_PLAN_NO_EXISTING_ENTERPRISE_CONTRACT_MAPPING']
 }];
 for(const moduleKey of quote.moduleKeys){
  const details=proposalModuleDetails(moduleKey);
  const mapped=moduleKey==='workforce_pro'?catalogItem('time_tracking'):null;
  candidates.push({
   sourceModule:moduleKey,
   existingCatalogKey:mapped?.key??null,
   entitlementKeys:mapped?.entitlements??[],
   certified:false,
   reasons:[
    ...details.gaps,
    ...(mapped?['EXISTING_CONTRACT_COVERS_ONLY_PART_OF_MODULE']:
      ['NO_VERIFIED_PRODUCTION_ENTITLEMENT_MAPPING']),
    'MODULE_PURCHASE_AND_ACCESS_NOT_CERTIFIED'
   ]
  });
 }
 const missingCommercialMappings=candidates
  .filter(x=>!x.existingCatalogKey).map(x=>x.sourceModule);
 const blockers=[
  'NO_APPROVED_LIVE_CONTRACT_WRITER',
  'NO_VERIFIED_STRIPE_LIVE_INVOICE',
  'NO_FISCAL_AND_OWNER_FINAL_APPROVAL',
  'LEGACY_CUSTOMER_RIGHTS_REQUIRE_RECONCILIATION',
  ...candidates.map(x=>'MAPPING_UNCERTIFIED:'+x.sourceModule)
 ];
 return {
  organizationId:args.organizationId,quoteVersion:quote.proposalVersion,
  seats:quote.seats,annualPretaxCents:quote.annualPrepayCents,
  candidates,preservedEntitlements:preserved.sort(),
  missingCommercialMappings,blockers,
  canActivate:false,changesLegacyContract:false,writesEntitlements:false
 };
}
