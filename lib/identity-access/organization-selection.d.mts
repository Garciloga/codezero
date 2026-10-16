export declare const ORGANIZATION_CONTEXT_COOKIE: 'codezero_organization';
export declare function validOrganizationSelectionId(value: unknown): value is string;
export type OwnOrganization = Readonly<{id:string;name:string;role:'owner'|'admin'|'manager'|'supervisor'|'learner'}>;
export declare function readOwnOrganizations(
  client: import('@supabase/supabase-js').SupabaseClient,
  actorId: string,
): Promise<{status:number;organizations?:ReadonlyArray<OwnOrganization>}>;
export declare function authorizeOrganizationSelection(
  client: import('@supabase/supabase-js').SupabaseClient,
  actorId: string,
  organizationId: string,
): Promise<{status:number}>;
