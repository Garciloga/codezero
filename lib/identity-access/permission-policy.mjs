/** Domain policy only. This is not a substitute for PostgreSQL RLS or row-scoped RPC checks. */
const ROLES = new Set(['owner', 'admin', 'manager', 'supervisor', 'learner']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validOrganizationId(value) {
  return typeof value === 'string' && UUID.test(value);
}

export function resolveOrganizationPermissions(input) {
  if (!input || !validOrganizationId(input.actorId) || !validOrganizationId(input.organizationId)) return null;
  const {actorId, organizationId, profileStatus, organizationActive, membership} = input;
  if (profileStatus !== 'active' || organizationActive !== true || !membership ||
      membership.active !== true || membership.user_id !== actorId ||
      membership.organization_id !== organizationId || !ROLES.has(membership.role)) return null;

  const admin = membership.role === 'owner' || membership.role === 'admin';
  const supervises = membership.role === 'manager' || membership.role === 'supervisor';
  const grants = Array.isArray(input.grants) ? input.grants.filter(grant =>
    grant && grant.user_id === actorId && grant.organization_id === organizationId &&
    validOrganizationId(grant.team_id)) : [];
  const delegatedView = grants.some(grant => grant.can_view === true);
  const delegatedInvite = grants.some(grant => grant.can_invite === true);

  return Object.freeze({
    role: membership.role,
    permissions: Object.freeze({
      canReadOwnMembership: true,
      canManageOrganization: admin,
      canManageMembers: admin,
      canViewScopedTeams: admin || supervises || delegatedView || delegatedInvite,
      canInviteToDelegatedTeams: admin || delegatedInvite,
      canCustomizeBrand: admin || membership.can_brand === true,
    }),
  });
}

export async function readOrganizationPermissions(client, actorId, organizationId) {
  if (!validOrganizationId(actorId) || !validOrganizationId(organizationId)) return {status: 400};
  try {
    const [profileResult, orgResult, memberResult] = await Promise.all([
      client.from('profiles').select('id,status').eq('id', actorId).maybeSingle(),
      client.from('organizations').select('id,active').eq('id', organizationId).maybeSingle(),
      client.from('organization_memberships').select('organization_id,user_id,role,active,can_brand')
        .eq('organization_id', organizationId).eq('user_id', actorId).eq('active', true).maybeSingle(),
    ]);
    if (profileResult.error || orgResult.error || memberResult.error) return {status: 503};
    if (!profileResult.data || profileResult.data.id !== actorId || !memberResult.data || !orgResult.data) return {status: 403};
    if (profileResult.data.status !== 'active' || orgResult.data.active !== true) return {status: 403};

    // Do not fetch other organizations' grants, or use service_role. The authenticated
    // client additionally enforces RLS; these filters are defense-in-depth.
    const readGrant = column => client.from('organization_team_grants')
      .select('organization_id,user_id,team_id,can_view,can_invite')
      .eq('organization_id', organizationId).eq('user_id', actorId).eq(column, true).limit(1);
    const [viewResult, inviteResult] = await Promise.all([readGrant('can_view'), readGrant('can_invite')]);
    if (viewResult.error || inviteResult.error) return {status: 503};
    const decision = resolveOrganizationPermissions({
      actorId, organizationId, profileStatus: profileResult.data.status,
      organizationActive: orgResult.data.active, membership: memberResult.data,
      grants: [...(viewResult.data ?? []), ...(inviteResult.data ?? [])],
    });
    if (!decision) return {status: 403};
    return {status: 200, body: {organizationId, ...decision}};
  } catch {
    return {status: 503};
  }
}
