/**
 * RLS-scoped administration reader. Provides only active identity memberships.
 * Never use this listing to authorize the write RPC; it performs a fresh check.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES = new Set(['owner', 'admin', 'manager', 'supervisor', 'learner']);
const MAX_ROWS = 200;

export async function readManageableMemberships(client, actorId, organizationId) {
  if (typeof actorId !== 'string' || !UUID.test(actorId)) return {status:401};
  if (typeof organizationId !== 'string' || !UUID.test(organizationId)) return {status:400};
  try {
    const [profile, organization, actor] = await Promise.all([
      client.from('profiles').select('id,status').eq('id', actorId).maybeSingle(),
      client.from('organizations').select('id,name,active').eq('id',organizationId).eq('active',true).maybeSingle(),
      client.from('organization_memberships').select('organization_id,user_id,role,active')
        .eq('organization_id',organizationId).eq('user_id',actorId).eq('active',true).maybeSingle(),
    ]);
    if ([profile,organization,actor].some(r => r.error)) return {status:503};
    if (profile.data?.id !== actorId || profile.data?.status !== 'active' ||
        organization.data?.id !== organizationId || organization.data?.active !== true ||
        actor.data?.organization_id !== organizationId || actor.data?.user_id !== actorId ||
        actor.data?.active !== true || !['owner','admin'].includes(actor.data?.role)) return {status:403};
    if (typeof organization.data.name !== 'string' || organization.data.name.length > 120 ||
        organization.data.name.trim().length < 2) return {status:503};
    const result = await client.from('organization_memberships')
      .select('organization_id,user_id,display_name,role,active,reports_to')
      .eq('organization_id',organizationId).eq('active',true).order('user_id').limit(MAX_ROWS+1);
    if (result.error || !Array.isArray(result.data) || result.data.length > MAX_ROWS) return {status:503};
    const members = [], seen = new Set();
    for (const r of result.data) {
      if (!r || r.organization_id !== organizationId || !UUID.test(r.user_id ?? '') ||
          seen.has(r.user_id) || r.active !== true || !ROLES.has(r.role) ||
          typeof r.display_name !== 'string' || r.display_name.trim().length < 1 ||
          r.display_name.length > 120 ||
          (r.reports_to != null && (!UUID.test(r.reports_to) || r.reports_to === r.user_id))) return {status:503};
      seen.add(r.user_id);
      members.push(Object.freeze({id:r.user_id,name:r.display_name,role:r.role,reportsTo:r.reports_to ?? null}));
    }
    members.sort((a,b) => a.name.localeCompare(b.name,'es') || a.id.localeCompare(b.id));
    return {status:200, body:Object.freeze({organizationId, organizationName:organization.data.name,
      actorId, actorRole:actor.data.role, members:Object.freeze(members)})};
  } catch {return {status:503};}
}
