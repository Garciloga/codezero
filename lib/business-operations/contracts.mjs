// Contrato Compartido V1 (Frente 1 ↔ Frente 2). Tipos y adaptadores LOCALES; no hay bus compartido.
export const CONTRACT_SCHEMA_VERSION=1;
export const EVENT_TYPES=Object.freeze(['handoff.completed','operations.task.completed','knowledge.article.published','onboarding.completed','coverage.risk.detected']);
export const ROLES=Object.freeze(['owner','admin','manager','supervisor','learner']);
const LEAD=new Set(['owner','admin','manager','supervisor']),ADMIN=new Set(['owner','admin']);

/** Capacidades derivadas SÓLO de un rol resuelto en servidor. */
export function capabilitiesFor(role){
 if(!ROLES.includes(role))return [];
 const caps=['ops.read','handoff.create_own','task.update_assigned','knowledge.draft','absence.self','comment.write'];
 if(LEAD.has(role))caps.push('handoff.manage','workflow.manage','task.approve','task.reassign','knowledge.publish','onboarding.manage','coverage.manage','pulse.read','audit.read','alerts.scan');
 if(ADMIN.has(role))caps.push('events.read','settings.manage');
 return caps;
}
export const isLeadRole=r=>LEAD.has(r);
export const isAdminRole=r=>ADMIN.has(r);

/**
 * Construye el contexto autorizado a partir de la membresía verificada en servidor.
 * Nunca se alimenta con organizationId/roles enviados por el cliente.
 */
export function buildBusinessContext({organizationId,actorId,role,locale,correlationId}){
 if(typeof organizationId!=='string'||typeof actorId!=='string'||!ROLES.includes(role))throw Error('INVALID_CONTEXT');
 return Object.freeze({organizationId,actorId,roles:Object.freeze([role]),capabilities:Object.freeze(capabilitiesFor(role)),locale:locale||'es',correlationId});
}
export const can=(ctx,cap)=>Boolean(ctx&&ctx.capabilities.includes(cap));

/** Convierte una fila de business_ops_events al formato V1. */
export function toContractEvent(row){
 if(!row||!EVENT_TYPES.includes(row.event_type)||row.schema_version!==1)throw Error('INVALID_EVENT');
 return {id:row.id,schemaVersion:1,eventType:row.event_type,organizationId:row.organization_id,resourceType:row.resource_type,resourceId:row.resource_id,occurredAt:new Date(row.occurred_at).toISOString(),payload:row.payload??{}};
}
export function validateContractEvent(e){
 const errs=[];
 if(!e||typeof e!=='object')return ['NOT_OBJECT'];
 for(const k of ['id','eventType','organizationId','resourceType','resourceId','occurredAt'])if(typeof e[k]!=='string'||!e[k])errs.push('MISSING_'+k);
 if(e.schemaVersion!==1)errs.push('SCHEMA_VERSION');
 if(!EVENT_TYPES.includes(e.eventType))errs.push('EVENT_TYPE');
 if(!e.payload||typeof e.payload!=='object'||Array.isArray(e.payload))errs.push('PAYLOAD');
 if(typeof e.occurredAt==='string'&&Number.isNaN(Date.parse(e.occurredAt)))errs.push('OCCURRED_AT');
 return errs;
}

/**
 * Puerto de métricas externas (p.ej. Frente 2 / BI). Opcional: el Frente 1 funciona sin él.
 * Un proveedor ausente devuelve {available:false}; nunca se inventan cifras.
 */
export function createMetricsPort(provider){
 return {async read(ctx,metric){
  if(!provider)return {available:false,metric,reason:'NO_PROVIDER'};
  try{const v=await provider(ctx,metric);return v&&typeof v.value==='number'?{available:true,metric,value:v.value,source:v.source??'external'}:{available:false,metric,reason:'NO_DATA'};}
  catch{return {available:false,metric,reason:'PROVIDER_ERROR'};}
 }};
}
