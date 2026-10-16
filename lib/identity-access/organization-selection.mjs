/** Own organization discovery is performed with the caller's authenticated RLS client.
 * This is not an access-control substitute for downstream row-level checks.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES = new Set(['owner', 'admin', 'manager', 'supervisor', 'learner']);
const MAX_MEMBERSHIPS = 200;
export const ORGANIZATION_CONTEXT_COOKIE = 'codezero_organization';

export function validOrganizationSelectionId(value) {
  return typeof value === 'string' && UUID.test(value);
}

export async function readOwnOrganizations(client, actorId) {
  if (!validOrganizationSelectionId(actorId)) return {status:401};
  try {
    const profile = await client.from('profiles').select('id,status').eq('id', actorId).maybeSingle();
    if (profile.error) return {status:503};
    if (!profile.data || profile.data.id !== actorId || profile.data.status !== 'active') return {status:403};

    const memberships = await client.from('organization_memberships')
      .select('organization_id,user_id,role,active')
      .eq('user_id', actorId).eq('active', true).limit(MAX_MEMBERSHIPS + 1);
    if (memberships.error || !Array.isArray(memberships.data) || memberships.data.length > MAX_MEMBERSHIPS) return {status:503};
    const byId = new Map();
    for (const row of memberships.data) {
      if (!row || row.user_id !== actorId || row.active !== true ||
          !validOrganizationSelectionId(row.organization_id) || !ROLES.has(row.role) ||
          byId.has(row.organization_id)) return {status:503};
      byId.set(row.organization_id, row.role);
    }
    if (byId.size === 0) return {status:200, organizations:[]};
    const organizations = await client.from('organizations')
      .select('id,name,active').in('id', [...byId.keys()])
      .eq('active', true).limit(MAX_MEMBERSHIPS + 1);
    if (organizations.error || !Array.isArray(organizations.data) || organizations.data.length > MAX_MEMBERSHIPS) return {status:503};
    const discovered = new Set();
    const entries = [];
    for (const row of organizations.data) {
      if (!row || !byId.has(row.id) || discovered.has(row.id) || row.active !== true ||
          typeof row.name !== 'string' || row.name.trim().length < 2 || row.name.length > 120) return {status:503};
      discovered.add(row.id);
      entries.push(Object.freeze({id:row.id,name:row.name,role:byId.get(row.id)}));
    }
    entries.sort((a,b) => a.name.localeCompare(b.name,'es') || a.id.localeCompare(b.id));
    return {status:200, organizations:Object.freeze(entries)};
  } catch { return {status:503}; }
}

export async function authorizeOrganizationSelection(client, actorId, organizationId) {
  if (!validOrganizationSelectionId(organizationId)) return {status:400};
  const listing = await readOwnOrganizations(client, actorId);
  if (listing.status !== 200) return {status:listing.status};
  return listing.organizations.some(org => org.id === organizationId)
    ? {status:204} : {status:403};
}
