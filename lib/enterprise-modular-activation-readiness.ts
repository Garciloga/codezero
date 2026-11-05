/**
 * Enterprise modular entitlements preflight. Read-only and fail-closed:
 * a TEST receipt is not a commercial contract, and proposal module names
 * are not production entitlement keys. Never provision from this output.
 */
import {ENTERPRISE_MODULES,type EnterpriseModuleKey} from './enterprise-modular-pricing-proposal.ts';
import {proposalModuleDetails} from './enterprise-feature-mapping-proposal.ts';

export type ModuleActivationGap={
 module:EnterpriseModuleKey;mappingStatus:string;gaps:readonly string[];
};
export type EnterpriseActivationPreflight={
 moduleGaps:readonly ModuleActivationGap[];
 blockers:readonly string[];
 readyForEntitlements:false;
 createsContract:false;
 grantsEntitlements:false;
 requiresOwnerFinalApproval:true;
};
export function inspectEnterpriseActivationPreflight(args:{
 moduleKeys:readonly string[];
 hasVerifiedLivePayment:boolean;
 fiscalPolicyApproved:boolean;
 legacyMigrationReviewed:boolean;
 productionCatalogCertified:boolean;
}):EnterpriseActivationPreflight{
 const gaps:ModuleActivationGap[]=[];
 if(args.moduleKeys.length===0)throw Error('ENTITLEMENT_MODULES_EMPTY');
 const valid=new Set(ENTERPRISE_MODULES.map(m=>m.key));
 const keys=[...new Set(args.moduleKeys)];
 if(keys.some(k=>!valid.has(k as EnterpriseModuleKey)))
  throw Error('ENTITLEMENT_MODULE_UNRECOGNIZED');
 for(const key of keys){
  const data=proposalModuleDetails(key as EnterpriseModuleKey);
  if(!data.readyToSell)gaps.push({
   module:key as EnterpriseModuleKey,
   mappingStatus:data.mapping.status,
   gaps:data.gaps.length?data.gaps:['MODULE_NOT_CERTIFIED_FOR_SALE']
  });
 }
 const blockers=[
  ...gaps.map(g=>'MODULE_NOT_CERTIFIED:'+g.module),
  ...(!args.hasVerifiedLivePayment?['NO_VERIFIED_LIVE_PAYMENT']:[]),
  ...(!args.fiscalPolicyApproved?['FISCAL_POLICY_NOT_APPROVED']:[]),
  ...(!args.legacyMigrationReviewed?['LEGACY_CONTRACT_MIGRATION_UNREVIEWED']:[]),
  ...(!args.productionCatalogCertified?['PRODUCTION_CATALOG_NOT_CERTIFIED']:[]),
  'PROVISIONING_WRITE_PATH_NOT_IMPLEMENTED'
 ];
 return {
  moduleGaps:gaps,blockers,readyForEntitlements:false,
  createsContract:false,grantsEntitlements:false,requiresOwnerFinalApproval:true
 };
}
