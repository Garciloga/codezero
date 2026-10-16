export type VisibleIdentityMember = Readonly<{id:string;name:string;role:'owner'|'admin'|'manager'|'supervisor'|'learner';reportsTo:string|null}>;
export type MembershipDirectory = Readonly<{organizationId:string;organizationName:string;actorId:string;actorRole:'owner'|'admin';members:ReadonlyArray<VisibleIdentityMember>}>;
export declare function readManageableMemberships(
  client: import('@supabase/supabase-js').SupabaseClient,
  actorId:string, organizationId:string
):Promise<{status:number;body?:MembershipDirectory}>;
