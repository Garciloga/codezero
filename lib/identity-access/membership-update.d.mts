export type MembershipChange = Readonly<{
  organizationId: string; targetUserId: string;
  role: 'owner'|'admin'|'manager'|'supervisor'|'learner';
  active: boolean; reportsTo: string|null;
}>;
export declare const MEMBERSHIP_MUTATION_BUCKET: 'identity-membership-change';
export declare function validateMembershipChange(input: unknown): MembershipChange|null;
export declare function prepareMembershipChange(client: import('@supabase/supabase-js').SupabaseClient,
  actorId: string, input: unknown): Promise<{status:number; change?:MembershipChange}>;
export declare function applyMembershipChange(client: import('@supabase/supabase-js').SupabaseClient,
  actorId: string, input: unknown, invoke: (args: {p_org:string;p_actor:string;p_target:string;
    p_role:string;p_reports:string|null;p_active:boolean})=>Promise<{error:unknown}>): Promise<{status:number}>;
