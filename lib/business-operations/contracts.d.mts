export type BusinessRole='owner'|'admin'|'manager'|'supervisor'|'learner';
export type BusinessEventType='handoff.completed'|'operations.task.completed'|'knowledge.article.published'|'onboarding.completed'|'coverage.risk.detected';
export type Capability=string;
export interface BusinessContextV1{readonly organizationId:string;readonly actorId:string;readonly roles:readonly BusinessRole[];readonly capabilities:readonly Capability[];readonly locale:string;readonly correlationId:string;}
export interface BusinessEventV1{id:string;schemaVersion:1;eventType:BusinessEventType;organizationId:string;resourceType:string;resourceId:string;occurredAt:string;payload:Record<string,unknown>;}
export const CONTRACT_SCHEMA_VERSION:1;
export const EVENT_TYPES:readonly BusinessEventType[];
export const ROLES:readonly BusinessRole[];
export function capabilitiesFor(role:string):Capability[];
export function isLeadRole(role:string):boolean;
export function isAdminRole(role:string):boolean;
export function buildBusinessContext(input:{organizationId:string;actorId:string;role:string;locale?:string;correlationId:string}):BusinessContextV1;
export function can(ctx:BusinessContextV1|null|undefined,cap:Capability):boolean;
export function toContractEvent(row:{id:string;schema_version:number;event_type:string;organization_id:string;resource_type:string;resource_id:string;occurred_at:string|Date;payload:Record<string,unknown>|null}):BusinessEventV1;
export function validateContractEvent(e:unknown):string[];
export type MetricResult={available:true;metric:string;value:number;source:string}|{available:false;metric:string;reason:'NO_PROVIDER'|'NO_DATA'|'PROVIDER_ERROR'};
export function createMetricsPort(provider?:((ctx:BusinessContextV1,metric:string)=>Promise<{value:number;source?:string}|null>)|null):{read(ctx:BusinessContextV1,metric:string):Promise<MetricResult>};
