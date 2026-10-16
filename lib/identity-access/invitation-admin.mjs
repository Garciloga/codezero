/** Read and mutate only invitations of organizations the caller administers.
 * App validation is defense-in-depth: Postgres RLS / transactional RPC is authoritative.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INVITABLE_ROLES = new Set(['admin', 'manager', 'supervisor', 'learner']);
const MAX_PENDING = 100;

export function isIdentityUuid(value) {
  return typeof value === 'string' && UUID.test(value);
}

async function verifyOrganizationAdmin(client, actorId, organizationId) {
  if (!isIdentityUuid(actorId)) return {status: 401};
  if (!isIdentityUuid(organizationId)) return {status: 400};
  try {
    const [profile, organization, actor] = await Promise.all([
      client.from('profiles').select('id,status').eq('id', actorId).maybeSingle(),
      client.from('organizations').select('id,name,active').eq('id', organizationId).eq('active',true).maybeSingle(),
      client.from('organization_memberships').select('organization_id,user_id,role,active')
        .eq('organization_id', organizationId).eq('user_id',actorId).eq('active',true).maybeSingle(),
    ]);
    if ([profile, organization, actor].some(response => !response || response.error)) return {status: 503};
    if (profile.data?.id !== actorId || profile.data.status !== 'active' ||
        organization.data?.id !== organizationId || organization.data.active !== true ||
        actor.data?.organization_id !== organizationId || actor.data.user_id !== actorId ||
        actor.data.active !== true || !['owner','admin'].includes(actor.data.role)) return {status: 403};
    if (typeof organization.data.name !== 'string' || organization.data.name.trim().length < 2 ||
        organization.data.name.length > 120) return {status: 503};
    return {status: 200, name: organization.data.name};
  } catch {return {status: 503};}
}

export async function readPendingInvitations(client, actorId, organizationId, now = new Date()) {
  const authorized = await verifyOrganizationAdmin(client, actorId, organizationId);
  if (authorized.status !== 200) return {status: authorized.status};
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return {status: 503};
  try {
    const result = await client.from('organization_invitations')
      .select('id,organization_id,email,role,expires_at,accepted_at,accepted_user_id,revoked_at')
      .eq('organization_id', organizationId).is('accepted_at',null).is('accepted_user_id',null).is('revoked_at',null)
      .gt('expires_at',now.toISOString()).order('expires_at').limit(MAX_PENDING+1);
    if (result.error || !Array.isArray(result.data) || result.data.length > MAX_PENDING) return {status: 503};
    const seen = new Set();
    const invitations = [];
    for (const invitation of result.data) {
      const expiresAt = Date.parse(invitation?.expires_at);
      if (!invitation || !isIdentityUuid(invitation.id) || invitation.organization_id !== organizationId ||
          seen.has(invitation.id) || !INVITABLE_ROLES.has(invitation.role) ||
          typeof invitation.email !== 'string' || invitation.email.length > 200 ||
          invitation.email.length < 3 || invitation.email !== invitation.email.toLowerCase() ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invitation.email) ||
          invitation.accepted_at != null || invitation.accepted_user_id != null || invitation.revoked_at != null ||
          !Number.isFinite(expiresAt) || expiresAt <= now.getTime()) return {status: 503};
      seen.add(invitation.id);
      invitations.push(Object.freeze({id:invitation.id,email:invitation.email,role:invitation.role,
        expiresAt:invitation.expires_at}));
    }
    return {status: 200, organizationId, organizationName: authorized.name,
      invitations: Object.freeze(invitations)};
  } catch {return {status: 503};}
}

/** Auth client checks the exact pending invitation; privileged RPC owns the transaction. */
export async function revokePendingInvitation(client, actorId, organizationId, invitationId, invoke,
    now = new Date()) {
  if (!isIdentityUuid(invitationId)) return {status: 400};
  const authorized = await verifyOrganizationAdmin(client, actorId, organizationId);
  if (authorized.status !== 200) return {status: authorized.status};
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) return {status: 503};
  try {
    const result = await client.from('organization_invitations')
      .select('id,organization_id,accepted_at,accepted_user_id,revoked_at,expires_at')
      .eq('id', invitationId).eq('organization_id',organizationId).maybeSingle();
    if (!result || result.error) return {status: 503};
    const invitation = result.data;
    if (!invitation || invitation.id !== invitationId || invitation.organization_id !== organizationId)
      return {status: 404};
    const expiresAt = Date.parse(invitation.expires_at);
    if (!Number.isFinite(expiresAt)) return {status: 503};
    if (invitation.accepted_at != null || invitation.accepted_user_id != null ||
        invitation.revoked_at != null || expiresAt <= now.getTime())
      return {status: 409};
    const response = await invoke({p_org: organizationId, p_actor: actorId, p_invite: invitationId});
    if (!response || !Object.prototype.hasOwnProperty.call(response,'error') ||
        response.error === undefined) return {status: 503};
    return {status: response.error === null ? 204 : 409};
  } catch {return {status: 503};}
}
