import type {FeatureSpec} from './feature-catalog.ts';
import type {CapabilityDecision} from './capability-decision.ts';

/** Talent has its own subscription, staff roles, consent and API permissions.
 * Public service pages are not a Talent seat, contract or access grant.
 */
export const TALENT_CAPABILITY_RULES={
 'talent.services.browse':{kind:'public_service',href:'/talent/planes'},
 'talent.on_demand.request':{kind:'on_demand',href:'/talent/on-demand'},
 'talent.operations.track':{kind:'operations',href:'/talent/operaciones/:organizationId'},
 'talent.intelligence.view':{kind:'intelligence',href:'/talent/inteligencia'}
} as const;
export type TalentPreflightContext={
 companyScopeVerified:boolean;
 onDemandEnabled:boolean;
 operationsEnabled:boolean;
 intelligenceEnabled:boolean;
 /** Exact result of existing requireTalent('vacancies.read','talent.pipeline'). */
 operationsAuthorized:boolean|null;
 /** Exact result of existing requireTalent('billing.read','talent.intelligence')
  * AND Talent owner AND explicit org-specific intelligence flag.
  */
 intelligenceAuthorized:boolean|null;
};
export function evaluateTalentPrerequisites(
 feature:FeatureSpec,ctx:TalentPreflightContext
):CapabilityDecision|null{
 const rule=TALENT_CAPABILITY_RULES[feature.id as keyof typeof TALENT_CAPABILITY_RULES];
 if(!rule)return null;
 const base:CapabilityDecision={
  featureId:feature.id,
  entitlementKey:feature.entitlementKey,
  source:'existing_route_preflight',
  roleRequirement:[], // Talent uses its own separate actor-role matrix.
  dependenciesVerified:true,
  state:'verification_unavailable'
 };
 if(feature.stage!=='route_mapped'||!ctx.companyScopeVerified)return base;
 if(feature.billingOwner!=='talent_legacy'||feature.entitlementKey!==null)
  return base; // Never infer Talent from plan_free/starter/pro/enterprise.
 if(rule.kind==='public_service')
  return {...base,state:'talent_service_entry'};
 if(rule.kind==='on_demand')
  return {...base,state:ctx.onDemandEnabled?'talent_service_entry':'feature_disabled'};
 if(rule.kind==='operations'){
  if(!ctx.operationsEnabled)return {...base,state:'feature_disabled'};
  return {...base,state:ctx.operationsAuthorized===true?'legacy_prerequisites_verified':
    ctx.operationsAuthorized===false?'talent_access_required':'verification_unavailable'};
 }
 if(!ctx.intelligenceEnabled)return {...base,state:'feature_disabled'};
 return {...base,state:ctx.intelligenceAuthorized===true?'legacy_prerequisites_verified':
  ctx.intelligenceAuthorized===false?'talent_access_required':'verification_unavailable'};
}

/** Known internal routes only. Tenant must be a UUID. No portal URL is a token. */
export function talentCapabilityHref(id:string,org:string):string|null{
 if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(org))return null;
 const rule=TALENT_CAPABILITY_RULES[id as keyof typeof TALENT_CAPABILITY_RULES];
 if(!rule)return null;
 return rule.href.replace(':organizationId',encodeURIComponent(org));
}
