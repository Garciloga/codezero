import {featureById, type FeatureSpec} from './feature-catalog.ts';
import {featureCommercialLink} from './plan-capability-matrix.ts';

/**
 * Fase 4 — evaluación estructurada, fail-closed y sin efectos secundarios.
 *
 * Nunca es un sustituto de las autorizaciones de los endpoints, RPC y RLS.
 * Solamente tres acciones Time Tracking tienen contrato de permiso conocido.
 * Una función sin conciliación conserva sus controles legacy (no se bloquea
 * ni se concede acceso por aparecer en esta matriz).
 */
export type CapabilityCheck =
 'planned'|'reconciliation_required'|'verification_unavailable'|
 'entitlement_required'|'role_required'|'employee_required'|'permission_verified'|
 'legacy_prerequisites_verified'|'feature_disabled'|'personal_access_required'|
 'contract_required'|'audience_required'|'email_confirmation_required'|
 'purchase_path_available'|'talent_service_entry'|'talent_access_required';

export type VerifiedModuleContext={
 /** Resultado de public.has_module_access del usuario autenticado. */
 entitlementGranted:boolean|null;
 /** Rol derivado de public.tt_my_context; no de una cabecera o parámetro. */
 role:string|null;
 /** Si el contexto operativo pudo consultarse sin error. */
 roleVerified:boolean;
 /** La ficha TT solo aplica a Clock In, no al manager viendo a su equipo. */
 employeeRegistered:boolean;
 /** Marcador adicional de readiness si el módulo declara un gate operativo. */
 runtimeReady:boolean|null;
};
export type CapabilityDecision={
 featureId:string;
 state:CapabilityCheck;
 entitlementKey:string|null;
 source:'unmapped'|'has_module_access'|'existing_route_preflight';
 roleRequirement:readonly string[];
 dependenciesVerified:boolean;
};
export const CAPABILITY_CHECK_LABELS:Readonly<Record<CapabilityCheck,string>>={
 planned:'Planeado · acceso aún no implementado',
 reconciliation_required:'En conciliación con permisos existentes',
 verification_unavailable:'No fue posible validar los permisos',
 entitlement_required:'Licencia o asiento por confirmar',
 role_required:'Tu rol no habilita esta operación',
 employee_required:'Necesitas una ficha activa de empleado',
 permission_verified:'Permiso verificado · el módulo conserva sus controles',
 legacy_prerequisites_verified:'Preverificación de ruta superada · falta conciliar licencia comercial',
 feature_disabled:'Módulo no habilitado en este entorno',
 personal_access_required:'Acceso personal al módulo no verificado',
 contract_required:'Contrato Enterprise vigente no identificado',
 audience_required:'Disponible para integrantes con perfil de empleado',
 email_confirmation_required:'Confirma tu correo para utilizar la mentoría',
 purchase_path_available:'Contratación personal independiente · verificar acceso o compra en el módulo',
 talent_service_entry:'Talent es un servicio independiente · consulta condiciones o regístrate',
 talent_access_required:'Acceso de Talent no habilitado para tu rol o contrato'
};
const ALL_ROLES=['owner','admin','manager','supervisor','learner'] as const;
const LEADERS=['owner','admin','manager','supervisor'] as const;
type Rule={roles:readonly string[];requiresEmployee:boolean;entitlementKey:string;runtimeFlag:string|null};

/** Solo declarar reglas cuya validación existe ya en el backend de Garciloga. */
export const VERIFIED_CAPABILITY_RULES:Readonly<Record<string,Rule>>={
 'workforce.clockin.record':{roles:ALL_ROLES,requiresEmployee:true,entitlementKey:'time_tracking',runtimeFlag:null},
 'workforce.timecards.review':{roles:LEADERS,requiresEmployee:false,entitlementKey:'time_tracking',runtimeFlag:null},
 'workforce.schedule.configure':{roles:LEADERS,requiresEmployee:false,entitlementKey:'time_tracking',runtimeFlag:null}
};

export function evaluateCapability(feature:FeatureSpec,context:VerifiedModuleContext):CapabilityDecision{
 const base={featureId:feature.id,entitlementKey:feature.entitlementKey,
  source:'unmapped' as CapabilityDecision['source'],roleRequirement:[] as readonly string[],dependenciesVerified:false};
 if(feature.stage==='planned')return {...base,state:'planned'};
 const rule=VERIFIED_CAPABILITY_RULES[feature.id];
 const link=featureCommercialLink(feature.id);
 if(!rule||!link||link.entitlementKey!==rule.entitlementKey||
    feature.entitlementKey!==rule.entitlementKey)
  return {...base,state:'reconciliation_required'};
 const dependenciesVerified=feature.dependencies.every(id=>{
  const dependency=featureById(id);
  const depRule=VERIFIED_CAPABILITY_RULES[id];
  // A dependent team view requires the same commercial entitlement, not an
  // employee punch registration for the administrator viewing the team.
  return !!dependency&&!!depRule&&dependency.stage==='route_mapped'
   &&depRule.entitlementKey===rule.entitlementKey;
 });
 const known={...base,source:'has_module_access' as const,roleRequirement:rule.roles,dependenciesVerified};
 if(!dependenciesVerified||context.entitlementGranted===null||!context.roleVerified
    ||(rule.runtimeFlag!==null&&context.runtimeReady===null))
  return {...known,state:'verification_unavailable'};
 if(context.entitlementGranted!==true)return {...known,state:'entitlement_required'};
 if(!context.role||!rule.roles.includes(context.role))return {...known,state:'role_required'};
 if(rule.runtimeFlag!==null&&context.runtimeReady!==true)return {...known,state:'verification_unavailable'};
 if(rule.requiresEmployee&&!context.employeeRegistered)return {...known,state:'employee_required'};
 return {...known,state:'permission_verified'};
}

/**
 * Authorized navigation only. Route action + RLS/API checks remain mandatory.
 * No arbitrary input may become an href (known internal destinations only).
 */
export function verifiedCapabilityHref(featureId:string,organizationId:string):string|null{
 if(!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(organizationId))return null;
 const routes:Readonly<Record<string,string>>={
  'workforce.clockin.record':'/asistencia',
  'workforce.timecards.review':'/asistencia/equipo',
  'workforce.schedule.configure':'/asistencia/configuracion'
 };
 const route=routes[featureId];
 return route?route+'?empresa='+encodeURIComponent(organizationId):null;
}
