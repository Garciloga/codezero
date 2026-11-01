import 'server-only';
import {randomUUID} from 'node:crypto';
import {workspaceUser} from '../../../workspace-server';
import {capabilitiesFor, isUuid, type BusinessContext} from '../domain/contract';

/** Resolves organization, roles and capabilities from the authenticated session + DB membership.
 * Client-provided ids/roles are never trusted beyond the organization id being looked up. */
export async function resolveBusinessContext(organizationId: string, locale = 'es') {
 if (!isUuid(organizationId)) return null;
 const session = await workspaceUser(); if (!session) return null;
 const {data: m, error} = await session.supabase.from('organization_memberships').select('role,active,organizations!inner(id,name,active)')
  .eq('organization_id', organizationId).eq('user_id', session.user.id).eq('active', true).maybeSingle();
 const org = (m as any)?.organizations;
 if (error || !m || !org?.active) return null;
 const ctx: BusinessContext = {organizationId, actorId: session.user.id, roles: [m.role], capabilities: capabilitiesFor([m.role]), locale, correlationId: randomUUID()};
 return {ctx, organizationName: String(org.name), supabase: session.supabase};
}
