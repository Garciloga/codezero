export type OrganizationRole = 'owner' | 'admin' | 'manager' | 'supervisor' | 'learner';
export type IdentityPermissions = Readonly<{
  canReadOwnMembership: boolean;
  canManageOrganization: boolean;
  canManageMembers: boolean;
  canViewScopedTeams: boolean;
  canInviteToDelegatedTeams: boolean;
  canCustomizeBrand: boolean;
}>;
export type PermissionDecision = Readonly<{role: OrganizationRole; permissions: IdentityPermissions}>;
export declare function validOrganizationId(value: unknown): value is string;
export declare function resolveOrganizationPermissions(input: {
  actorId: string;
  organizationId: string;
  profileStatus: unknown;
  organizationActive: unknown;
  membership: {user_id: string; organization_id: string; active: boolean; role: string; can_brand?: boolean} | null;
  grants?: Array<{user_id: string; organization_id: string; team_id: string; can_view?: boolean; can_invite?: boolean}>;
} | null): PermissionDecision | null;
export declare function readOrganizationPermissions(client: import('@supabase/supabase-js').SupabaseClient, actorId: string, organizationId: string): Promise<
  {status: number; body?: {organizationId: string; role: OrganizationRole; permissions: IdentityPermissions}}
>;
