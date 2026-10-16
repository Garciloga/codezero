/** Identity-only guard. Database RPC must enforce these constraints transactionally too. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES = new Set(['owner', 'admin', 'manager', 'supervisor', 'learner']);
export const MEMBERSHIP_MUTATION_BUCKET = 'identity-membership-change';

export function validateMembershipChange(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const {organizationId, targetUserId, role, active, reportsTo} = input;
  if (typeof organizationId !== 'string' || !UUID.test(organizationId) ||
      typeof targetUserId !== 'string' || !UUID.test(targetUserId) ||
      !ROLES.has(role) || typeof active !== 'boolean' ||
      (reportsTo !== null && reportsTo !== undefined && (typeof reportsTo !== 'string' || !UUID.test(reportsTo))) ||
      reportsTo === targetUserId || (role === 'owner' && reportsTo != null)) return null;
  return Object.freeze({organizationId, targetUserId, role, active, reportsTo:reportsTo ?? null});
}

/** Authenticated RLS client verifies current state; service RPC is used only afterwards. */
export async function prepareMembershipChange(client, actorId, raw) {
  const change = validateMembershipChange(raw);
  if (!change) return {status:400};
  if (typeof actorId !== 'string' || !UUID.test(actorId)) return {status:401};
  // Self-modification (including self-promotion/deactivation) requires another authorized actor.
  if (actorId === change.targetUserId) return {status:403};
  const {organizationId, targetUserId, role, reportsTo} = change;
  try {
    const [profile, org, actor, target] = await Promise.all([
      client.from('profiles').select('id,status').eq('id',actorId).maybeSingle(),
      client.from('organizations').select('id,active').eq('id',organizationId).maybeSingle(),
      client.from('organization_memberships').select('organization_id,user_id,role,active')
        .eq('organization_id',organizationId).eq('user_id',actorId).eq('active',true).maybeSingle(),
      client.from('organization_memberships').select('organization_id,user_id,role,active')
        .eq('organization_id',organizationId).eq('user_id',targetUserId).maybeSingle(),
    ]);
    if ([profile,org,actor,target].some(result => result.error)) return {status:503};
    if (profile.data?.id !== actorId || profile.data?.status !== 'active') return {status:403};
    if (org.data?.id !== organizationId || org.data?.active !== true) return {status:403};
    if (actor.data?.organization_id !== organizationId || actor.data?.user_id !== actorId ||
        actor.data?.active !== true || !['owner','admin'].includes(actor.data?.role)) return {status:403};
    if (target.data?.organization_id !== organizationId || target.data?.user_id !== targetUserId) return {status:404};
    // Only an existing owner can grant or change any owner role.
    if (actor.data.role !== 'owner' && (role === 'owner' || target.data.role === 'owner')) return {status:403};
    if (!ROLES.has(target.data.role)) return {status:503};
    if (reportsTo) {
      const manager = await client.from('organization_memberships').select('organization_id,user_id,role,active')
        .eq('organization_id',organizationId).eq('user_id',reportsTo).eq('active',true).maybeSingle();
      if (manager.error) return {status:503};
      if (manager.data?.organization_id !== organizationId || manager.data.user_id !== reportsTo ||
          !['owner','admin','manager','supervisor'].includes(manager.data.role)) return {status:400};
    }
    return {status:200, change};
  } catch { return {status:503}; }
}

/** Admin RPC owns transaction, last-owner invariant, cycle prevention and audit. */
export async function applyMembershipChange(client, actorId, raw, invoke) {
  const checked = await prepareMembershipChange(client, actorId, raw);
  if (checked.status !== 200) return {status:checked.status};
  try {
    const {organizationId, targetUserId, role, active, reportsTo} = checked.change;
    const result = await invoke({p_org:organizationId,p_actor:actorId,p_target:targetUserId,
      p_role:role,p_reports:reportsTo,p_active:active});
    // Never reveal Postgres exception messages; they may include tenant details.
    if (!result || !Object.prototype.hasOwnProperty.call(result,'error')) return {status:503};
    return {status:result.error ? 409 : 204};
  } catch { return {status:503}; }
}
