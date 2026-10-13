/**
 * Organization role capabilities. A coarse server-side gate, NOT tenant
 * authorization by itself: queries must scope organization_id and verify
 * active membership and target visibility with PostgreSQL RLS.
 *
 * Optional grants must be read from an authenticated, tenant-scoped lookup,
 * never request parameters, cookies, or editable JWT user_metadata.
 */
export const ORGANIZATION_CAPABILITIES = [
  'organization.read',
  'members.read',
  'members.manage',
  'invites.create',
  'teams.view',
  'teams.manage',
  'learning.view',
  'learning.assign',
  'brand.manage',
  'audit.view',
] as const;
export type OrganizationCapability = typeof ORGANIZATION_CAPABILITIES[number];
export type OrganizationRole = 'owner' | 'admin' | 'manager' | 'supervisor' | 'learner';
export type VerifiedOrganizationGrants = Readonly<{
  canViewTeam?: boolean;
  canInvite?: boolean;
  canBrand?: boolean;
}>;
const ALL = ORGANIZATION_CAPABILITIES as readonly OrganizationCapability[];
const ROLE_CAPABILITIES: Record<OrganizationRole,readonly OrganizationCapability[]> = {
  owner: ALL,
  admin: ALL,
  manager: ['organization.read','members.read','teams.view','learning.view','learning.assign'],
  supervisor: ['organization.read','members.read','teams.view','learning.view','learning.assign'],
  learner: ['organization.read','members.read','learning.view'],
};
const OWN = Object.prototype.hasOwnProperty;
export function validOrganizationRole(role: unknown): role is OrganizationRole {
  return typeof role === 'string' && OWN.call(ROLE_CAPABILITIES,role);
}
/** Deny unknown roles, capabilities and missing optional grants. */
export function hasOrganizationCapability(
  role: unknown, capability: OrganizationCapability, grants: VerifiedOrganizationGrants = {},
): boolean {
  if (!validOrganizationRole(role) || !ALL.includes(capability)) return false;
  if (ROLE_CAPABILITIES[role].includes(capability)) return true;
  if (capability === 'teams.view') return grants.canViewTeam === true;
  if (capability === 'invites.create') return grants.canInvite === true;
  if (capability === 'brand.manage') return grants.canBrand === true;
  return false;
}
