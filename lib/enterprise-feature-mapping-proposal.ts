/**
 * Editorial bridge from premium proposal to the *existing* feature inventory.
 * This is NOT a source of access permissions, Stripe products or production
 * readiness. Do not turn these associations into entitlements automatically.
 *
 * Status "mapped_candidate" = route/catalog identified, NOT verified end-to-end.
 * "planned" = no mapped production route in the canonical feature inventory.
 * "needs_inventory" = not represented by a specific capability in that inventory.
 */
import {FEATURE_CATALOG,featureById, type FeatureSpec} from './feature-catalog.ts';
import {ENTERPRISE_MODULES, ENTERPRISE_BUNDLES, type EnterpriseModuleKey, type EnterpriseBundleKey} from './enterprise-modular-pricing-proposal.ts';

export type ProposalMappingStatus='mapped_candidate'|'planned'|'needs_inventory';
export type ProposedModuleMapping={
  moduleKey:EnterpriseModuleKey;
  featureIds:readonly string[];
  status:ProposalMappingStatus;
  caveat:string;
};

/** Never classify a personal learning route as an exclusive paid enterprise right. */
export const ENTERPRISE_FEATURE_MAPPING:readonly ProposedModuleMapping[]=[
  {
    moduleKey:'prisma_intelligence',
    featureIds:['prisma.scenarios.open','prisma.decisions.explore','prisma.evidence.review','intelligence.talent_radar.view','intelligence.monthly.view'],
    status:'mapped_candidate',
    caveat:'Las rutas personales existentes no se transforman automáticamente en funciones exclusivas ni se garantiza acceso a analíticas empresariales.',
  },
  {
    moduleKey:'workforce_pro',
    featureIds:['workforce.clockin.record','workforce.timecards.review','workforce.schedule.configure','workforce.timeoff.manage','workforce.documents.manage'],
    status:'mapped_candidate',
    caveat:'Clock-in/Time Tracking comparten alcance comercial. Time Off, documentos, firma simple y offboarding tienen código integrado; las rutas del inventario ya están conciliadas; route_mapped no certifica derechos comerciales. El paquete requiere reconciliar derechos y certificar entrega por tenant antes de venderse. Documentos conserva sus derechos gratuitos existentes.',
  },
  {
    moduleKey:'talent_development',
    featureIds:['academy.corporate.open','academy.assignments.manage','academy.campaigns.manage','people.onboarding.manage','people.oneonone.meet','people.performance.review','growth.plan90.team','growth.mentoring.team'],
    status:'mapped_candidate',
    caveat:'Las capacidades ya incluidas en contratos vigentes no deben volver a cobrarse; Talent On-Demand no pertenece a este módulo.',
  },
  {
    moduleKey:'harkat_commercial',
    featureIds:[],
    status:'needs_inventory',
    caveat:'Harkat para clientes no está individualizado en el inventario canónico; la operación interna de Garciloga no debe venderse como CRM externo.',
  },
  {
    moduleKey:'finance_pro',
    featureIds:[],
    status:'needs_inventory',
    caveat:'Finanzas internas de Garciloga no son automáticamente un módulo financiero multiempresa para clientes.',
  },
  {
    moduleKey:'nara_copilot',
    featureIds:[],
    status:'needs_inventory',
    caveat:'Requiere definir asistencia disponible para clientes, cuotas de IA, uso medido, seguridad y aprobación de costos.',
  },
] as const;

export const NON_BUNDLED_EXTERNAL_SERVICES=[
  'talent.on_demand.request',
  'talent.services.browse',
  'talent.operations.track',
  'talent.intelligence.view',
  'growth.opportunities.view',
] as const;

/** Resolved inventory is useful for admin REVIEW, not user feature gating. */
export type ProposedFeatureView={
  featureId:string;title:string;stage:FeatureSpec['stage'];
  billingOwner:FeatureSpec['billingOwner'];routePattern:string|null;
  linkedToExistingCommercialCatalog:boolean;
};

const EXISTING_CONFIRMED_LINKS=new Set([
  'workforce.clockin.record','workforce.timecards.review','workforce.schedule.configure'
]);

export function proposalModuleDetails(moduleKey:EnterpriseModuleKey):{
  mapping:ProposedModuleMapping;
  features:ProposedFeatureView[];
  gaps:string[];
  readyToSell:false;
}{
  const mapping=ENTERPRISE_FEATURE_MAPPING.find(m=>m.moduleKey===moduleKey);
  if(!mapping)throw Error('UNKNOWN_MODULE_MAPPING');
  const features:ProposedFeatureView[]=mapping.featureIds.map(featureId=>{
    const f=featureById(featureId);
    if(!f)throw Error('MISSING_CANONICAL_FEATURE:'+featureId);
    return {featureId,title:f.title,stage:f.stage,billingOwner:f.billingOwner,
      routePattern:f.routePattern,linkedToExistingCommercialCatalog:EXISTING_CONFIRMED_LINKS.has(featureId)};
  });
  const gaps=[
    ...(mapping.status==='needs_inventory'?['MISSING_INVENTORY']:[]),
    ...features.filter(f=>f.stage==='planned').map(f=>'PLANNED:'+f.featureId),
    ...features.filter(f=>!f.linkedToExistingCommercialCatalog).map(f=>'COMMERCIAL_RECONCILIATION:'+f.featureId)
  ];
  return {mapping,features,gaps,readyToSell:false};
}

export function proposalBundleDetails(bundleKey:EnterpriseBundleKey){
  const bundle=ENTERPRISE_BUNDLES.find(b=>b.key===bundleKey);
  if(!bundle)throw Error('UNKNOWN_BUNDLE_MAPPING');
  return {key:bundle.key,modules:bundle.modules.map(key=>proposalModuleDetails(key)),readyToSell:false as const};
}

export function auditEnterpriseFeatureMapping(){
  const registeredModules=new Set(ENTERPRISE_MODULES.map(x=>x.key));
  const canonicalIds=new Set(FEATURE_CATALOG.map(x=>x.id));
  const mappedKeys=ENTERPRISE_FEATURE_MAPPING.map(x=>x.moduleKey);
  const mappedIds=ENTERPRISE_FEATURE_MAPPING.flatMap(x=>x.featureIds);
  const duplicateIds=mappedIds.filter((id,i)=>mappedIds.indexOf(id)!==i);
  const missingIds=mappedIds.filter(id=>!canonicalIds.has(id));
  const missingModules=[...registeredModules].filter(k=>!mappedKeys.includes(k));
  const externalMisclassified=NON_BUNDLED_EXTERNAL_SERVICES.filter(id=>mappedIds.includes(id));
  return {
    moduleCount:registeredModules.size,
    mappedModuleCount:mappedKeys.length,
    mappedFeatureCount:new Set(mappedIds).size,
    candidateFeatureCount:mappedIds.filter(id=>featureById(id)?.stage==='route_mapped').length,
    plannedFeatureCount:mappedIds.filter(id=>featureById(id)?.stage==='planned').length,
    modulesNeedingInventory:ENTERPRISE_FEATURE_MAPPING.filter(x=>x.status==='needs_inventory').map(x=>x.moduleKey),
    missingModules,missingIds,duplicateIds,externalMisclassified,
    valid:missingModules.length===0&&missingIds.length===0&&duplicateIds.length===0&&externalMisclassified.length===0
  };
}
