import {COMMERCIAL_CATALOG, sellableNow, type BaseKey, type CatalogItem, type ReadinessFlags} from './commercial-catalog.ts';
import {FEATURE_CATALOG, type FeatureSpec} from './feature-catalog.ts';

/**
 * Phase 3: commercial comparison derived from existing approved metadata.
 * It NEVER grants a feature, replaces contract terms or triggers Stripe.
 * "Not declared" is not proof of exclusion from a legacy contract.
 */
export const PLAN_ORDER = ['free','starter','pro','enterprise'] as const satisfies readonly BaseKey[];
export type PlanCell =
 'base'|'declared_inclusion'|'declared_pending_readiness'|'eligible_for_quote'|
 'not_declared'|'separate_billing'|'contract_review';

export const PLAN_CELL_LABELS:Readonly<Record<PlanCell,string>> = {
 base:'Plan base',
 declared_inclusion:'Inclusión declarada*',
 declared_pending_readiness:'Declarado · por habilitar*',
 eligible_for_quote:'Cotizable si habilitado',
 not_declared:'Sin inclusión registrada',
 separate_billing:'Contratación independiente',
 contract_review:'Según contrato'
};

/** External products never become included just because a core plan is chosen. */
export function catalogPlanCell(
 item:Pick<CatalogItem,'key'|'kind'|'flow'|'includedIn'|'requiresBase'|'billing'|'sellable'|'readiness'>,
 plan:BaseKey,
 ready:ReadinessFlags={},
 newCheckoutEnabled=false
):PlanCell {
 if(item.kind==='base')return item.key===`plan_${plan}`?'base':'not_declared';
 if(item.flow.startsWith('legacy:talent-')||item.flow==='legacy:opportunities-v1')return 'separate_billing';
 if(plan==='enterprise')return 'contract_review';
 if(item.flow==='included:enterprise-base')return 'not_declared';
 if(item.includedIn.includes(plan))
  return sellableNow(item as CatalogItem,ready)?'declared_inclusion':'declared_pending_readiness';
 if(item.flow!=='commercial-v1')return 'separate_billing';
 if(item.requiresBase.length&&!item.requiresBase.includes(plan))return 'not_declared';
 return newCheckoutEnabled&&sellableNow(item as CatalogItem,ready)?'eligible_for_quote':'not_declared';
}

/**
 * Display only vetted exact links between a functional ID and an existing
 * commercial product. We deliberately do not map Academy's entire learning
 * tree to a single learning-route offer, nor the Talent business to a core
 * subscription.
 */
export const CONFIRMED_FEATURE_COMMERCIAL_LINKS = [
 {featureId:'workforce.clockin.record',commercialKey:'time_tracking',entitlementKey:'time_tracking'},
 {featureId:'workforce.timecards.review',commercialKey:'time_tracking',entitlementKey:'time_tracking'},
 {featureId:'workforce.schedule.configure',commercialKey:'time_tracking',entitlementKey:'time_tracking'}
] as const;

export type FeatureCommercialStatus='planned'|'exact_catalog_link'|'reconciliation_required';
export function featureCommercialStatus(feature:Pick<FeatureSpec,'id'|'stage'>):FeatureCommercialStatus{
 if(feature.stage==='planned')return 'planned';
 return CONFIRMED_FEATURE_COMMERCIAL_LINKS.some(x=>x.featureId===feature.id)?'exact_catalog_link':'reconciliation_required';
}
export function featureCommercialLink(featureId:string){
 return CONFIRMED_FEATURE_COMMERCIAL_LINKS.find(x=>x.featureId===featureId)??null;
}

export const COMMERCIAL_MATRIX_ROWS = COMMERCIAL_CATALOG.filter(i=>i.kind!=='base');

export function matrixAudit(){
 const all=new Set(FEATURE_CATALOG.map(f=>f.id));
 const products=new Map(COMMERCIAL_CATALOG.map(p=>[p.key,p]));
 const verifiedLinks=CONFIRMED_FEATURE_COMMERCIAL_LINKS.filter(link=>
  all.has(link.featureId)&&products.get(link.commercialKey)?.entitlements.includes(link.entitlementKey));
 return {
  catalogItems:COMMERCIAL_CATALOG.length,
  capabilities:FEATURE_CATALOG.length,
  exactLinks:verifiedLinks.length,
  pendingReconciliation:FEATURE_CATALOG.filter(f=>featureCommercialStatus(f)==='reconciliation_required').length,
  planned:FEATURE_CATALOG.filter(f=>f.stage==='planned').length
 };
}

export type VerifiedCompanyPlan = {plan:BaseKey|null;status:'active'|'unverified'|'expired';seatLimit:number|null};
/** A signed-in actor's RLS-visible contract only; never substitute Free for unknown. */
export function verifyCompanyPlan(
 contract:{plan_name:string|null;active:boolean;valid_until:string|null;seat_limit:number|null}|null,
 verified:boolean,
 now=Date.now()
):VerifiedCompanyPlan{
 if(!verified||!contract)return {plan:null,status:'unverified',seatLimit:null};
 const expires=contract.valid_until===null?NaN:Date.parse(contract.valid_until);
 if(!contract.active||!Number.isFinite(expires)||expires<=now)
  return {plan:null,status:'expired',seatLimit:null};
 const candidate=contract.plan_name;
 if(!PLAN_ORDER.some(p=>p===candidate))
  return {plan:null,status:'unverified',seatLimit:contract.seat_limit};
 return {plan:candidate as BaseKey,status:'active',seatLimit:contract.seat_limit};
}
