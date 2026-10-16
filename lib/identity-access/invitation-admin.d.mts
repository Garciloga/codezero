export declare function isIdentityUuid(value: unknown): value is string;
export type PendingInvitation = Readonly<{id:string;email:string;role:'admin'|'manager'|'supervisor'|'learner';expiresAt:string}>;
export declare function readPendingInvitations(client: import('@supabase/supabase-js').SupabaseClient,
  actorId:string,organizationId:string,now?:Date):Promise<{status:number;organizationId?:string;
  organizationName?:string;invitations?:ReadonlyArray<PendingInvitation>}>;
export declare function revokePendingInvitation(client: import('@supabase/supabase-js').SupabaseClient,
  actorId:string,organizationId:string,invitationId:string,
  invoke:(args:{p_org:string;p_actor:string;p_invite:string})=>Promise<{error:unknown}>,
  now?:Date):Promise<{status:number}>;
