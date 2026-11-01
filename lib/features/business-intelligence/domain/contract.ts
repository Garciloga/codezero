/** Shared contract V1 (Frente 1 / Frente 2 compatibility). Pure, no I/O. */
export const BUSINESS_CONTRACT_VERSION = 1 as const;
export const ORG_ROLES = ['owner','admin','manager','supervisor','learner'] as const;
export type OrgRole = typeof ORG_ROLES[number];
export type Capability =
 | 'bi.read' | 'bi.export' | 'bi.settings'
 | 'quality.write' | 'quality.review' | 'quality.appeal'
 | 'health.write' | 'talent.write' | 'talent.self' | 'process.write'
 | 'voice.write' | 'voice.submit'
 | 'services.request' | 'services.manage' | 'services.approve';
/** Resolved server-side only. Never built from client-provided roles. */
export type BusinessContext = {
 organizationId: string; actorId: string; roles: OrgRole[]; capabilities: Capability[];
 locale: string; correlationId: string;
};
const ALL: Capability[] = ['bi.read','bi.export','bi.settings','quality.write','quality.review','quality.appeal','health.write','talent.write','talent.self','process.write','voice.write','voice.submit','services.request','services.manage','services.approve'];
const LEAD: Capability[] = ['bi.read','quality.write','quality.appeal','health.write','talent.write','talent.self','process.write','voice.write','voice.submit','services.request'];
export const ROLE_CAPABILITIES: Record<OrgRole, readonly Capability[]> = Object.freeze({
 owner: ALL, admin: ALL, manager: LEAD, supervisor: LEAD,
 learner: ['quality.appeal','talent.self','voice.submit'],
});
export function capabilitiesFor(roles: readonly string[]): Capability[] {
 const out = new Set<Capability>();
 for (const r of roles) if ((ORG_ROLES as readonly string[]).includes(r)) ROLE_CAPABILITIES[r as OrgRole].forEach(c => out.add(c));
 return [...out].sort();
}
export function can(ctx: Pick<BusinessContext,'capabilities'>, cap: Capability) { return ctx.capabilities.includes(cap); }

export const OWN_EVENT_TYPES = ['quality.audit.completed','customer.health.updated','talent.match.reviewed',
 'process.improvement.completed','voice.feedback.submitted','business.service.requested'] as const;
/** Front 1 events: accepted by adapters only, never required. */
export const FOREIGN_EVENT_TYPES = ['handoff.completed','operations.task.completed'] as const;
export type BusinessEventType = typeof OWN_EVENT_TYPES[number] | typeof FOREIGN_EVENT_TYPES[number];
export type BusinessEvent<P = Record<string, unknown>> = {
 id: string; schemaVersion: 1; eventType: BusinessEventType; organizationId: string;
 resourceType: string; resourceId: string; occurredAt: string; payload: P;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
export function parseEvent(raw: unknown): BusinessEvent | null {
 if (!raw || typeof raw !== 'object') return null;
 const e = raw as Record<string, unknown>;
 if (e.schemaVersion !== 1 || !isUuid(e.id) || !isUuid(e.organizationId) || !isUuid(e.resourceId)) return null;
 if (![...OWN_EVENT_TYPES, ...FOREIGN_EVENT_TYPES].includes(e.eventType as never)) return null;
 if (typeof e.resourceType !== 'string' || !/^[a-z_.]{2,60}$/.test(e.resourceType)) return null;
 if (typeof e.occurredAt !== 'string' || Number.isNaN(Date.parse(e.occurredAt))) return null;
 if (!e.payload || typeof e.payload !== 'object' || Array.isArray(e.payload)) return null;
 return e as unknown as BusinessEvent;
}
export function buildEvent(id: string, eventType: typeof OWN_EVENT_TYPES[number], organizationId: string,
 resourceType: string, resourceId: string, payload: Record<string, unknown>, now = new Date()): BusinessEvent {
 return {id, schemaVersion: 1, eventType, organizationId, resourceType, resourceId, occurredAt: now.toISOString(), payload};
}
