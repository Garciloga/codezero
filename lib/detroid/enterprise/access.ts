import type {
  LaboratoryAccessSnapshot, LaboratoryAccessSource, LaboratoryPermission, ScopedResource,
} from './contracts.ts';

const ROLE_SET = new Set(['owner', 'admin', 'manager', 'supervisor', 'learner']);
const PERMISSIONS = new Set<LaboratoryPermission>(['read', 'edit', 'review', 'publish', 'assign']);
const validId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 128 && !/[\p{Cc}\p{Cf}<>]/u.test(value) && value.trim() === value;

/** A pure fail-closed policy, usable with in-memory or live database fixtures. */
export function mayUseLaboratory(
  snapshot: LaboratoryAccessSnapshot | null,
  actorId: string,
  resource: ScopedResource,
  permission: LaboratoryPermission,
): boolean {
  if (!validId(actorId) || !validId(resource?.organizationId) ||
      (resource.teamId != null && !validId(resource.teamId)) ||
      !PERMISSIONS.has(permission) || !snapshot) return false;
  const {profile, organization, membership} = snapshot;
  if (profile?.id !== actorId || profile.status !== 'active' ||
      organization?.id !== resource.organizationId || !organization.active ||
      membership?.userId !== actorId || membership.organizationId !== resource.organizationId ||
      !membership.active || !ROLE_SET.has(membership.role)) return false;

  // Existing organization owner/admin is the only built-in all-scope delegation.
  if (membership.role === 'owner' || membership.role === 'admin') return true;
  // No implicit grants from can_brand, can_view, can_invite, or being manager.
  return Array.isArray(snapshot.laboratoryGrants) && snapshot.laboratoryGrants.some(grant =>
    grant != null && typeof grant === 'object' && !Array.isArray(grant) &&
    grant.active === true && grant.organizationId === resource.organizationId &&
    grant.userId === actorId && grant.permission === permission &&
    (grant.teamId === null ||
      (typeof grant.teamId === 'string' && validId(grant.teamId) && grant.teamId === resource.teamId)));
}

/**
 * Only invoke from a server handler after getUser()/workspaceUser() authenticates the actor.
 * Each call re-reads live authorization; clients cannot submit a permissions snapshot.
 * The eventual database write MUST repeat this check transactionally, under locking/RLS.
 */
export async function requireLaboratoryPermission(
  source: LaboratoryAccessSource,
  authenticatedActorId: string,
  resource: ScopedResource,
  permission: LaboratoryPermission,
): Promise<void> {
  if (!validId(authenticatedActorId) || !validId(resource?.organizationId) ||
      (resource.teamId != null && !validId(resource.teamId)) || !PERMISSIONS.has(permission)) {
    throw new Error('INVALID_LAB_ACCESS_REQUEST');
  }
  let snapshot: LaboratoryAccessSnapshot | null;
  try {
    snapshot = await source.loadAccessSnapshot(authenticatedActorId, resource.organizationId);
  } catch {
    // Do not fall back to a cached grant or allow when membership tables are unavailable.
    throw new Error('LAB_ACCESS_UNAVAILABLE');
  }
  // Uniform denial prevents existence probing across tenant boundaries.
  if (!mayUseLaboratory(snapshot, authenticatedActorId, resource, permission)) {
    throw new Error('NOT_FOUND');
  }
}
