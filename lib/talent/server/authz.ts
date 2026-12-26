import "server-only";
import {liveBillingEnabled} from "../finance/live";
import { cache } from "react";
import { createServerSupabase, getServerUser } from "../../supabase-server";
import { createAdminSupabase } from "../../admin";
import { isUuid } from "../../workspace-sandbox";
import {
  TalentError, TALENT_RPC, TALENT_ROLES, can, isTalentFeatureEnabled, talentGloballyEnabled, globallyDisabled, talentErrorFromDb,
  type MoveApplicationInput, type MoveApplicationResult, type TalentActorRole, type TalentFlag,
  type TalentPermission, type TalentStaffRole, type Uuid,
} from "../core/index.ts";

export interface TalentContext {
  userId: Uuid;
  organizationId: Uuid;
  /** Staff role from talent_private.member_roles, or "candidate" if a server-written link exists. */
  role: TalentActorRole;
  candidateIds: Uuid[];
  flags: { flag: string; enabled: boolean }[];
}

/**
 * Resolves the actor for one organization. Identity comes from the verified session
 * (auth.getUser, never user_metadata); role rows are read with the service client but
 * filtered by that verified id, so this never trusts client input for authorization.
 * Every data query must still go through createServerSupabase() so RLS remains the guard.
 */
export const getTalentContext = cache(async (organizationId: string): Promise<TalentContext | null> => {
  if (!isUuid(organizationId)) return null;
  const { data: { user } } = await getServerUser();
  if (!user) return null;
  const admin = createAdminSupabase();
  if(liveBillingEnabled()){
    const {data,error}=await admin.rpc('talent_live_context_v1',{p_org:organizationId,p_actor:user.id});
    if(error||!data)return null;
    const staff=(TALENT_ROLES as readonly string[]).includes(data.staff)?data.staff as TalentStaffRole:null;
    const candidateIds=(data.candidateIds??[]) as Uuid[];
    const role=staff??(candidateIds.length?'candidate':null);
    return role?{userId:user.id,organizationId,role,candidateIds,flags:data.flags??[]}:null;
  }
  const priv = admin.schema("talent_private");
  const [{ data: roleRow }, { data: links }, { data: profile }, { data: flags }] = await Promise.all([
    priv.from("member_roles").select("role,active").eq("organization_id", organizationId).eq("user_id", user.id).maybeSingle(),
    priv.from("candidate_links").select("candidate_id").eq("organization_id", organizationId).eq("user_id", user.id),
    admin.from("profiles").select("status").eq("id", user.id).maybeSingle(),
    admin.from("talent_feature_flags").select("flag,enabled").eq("organization_id", organizationId),
  ]);
  if (profile?.status !== "active") return null;
  const staff = roleRow?.active && (TALENT_ROLES as readonly string[]).includes(roleRow.role) ? (roleRow.role as TalentStaffRole) : null;
  const candidateIds = (links ?? []).map((l) => l.candidate_id as Uuid);
  const role: TalentActorRole | null = staff ?? (candidateIds.length ? "candidate" : null);
  if (!role) return null;
  return { userId: user.id, organizationId, role, candidateIds, flags: flags ?? [] };
});

export async function requireTalent(organizationId: string, permission: TalentPermission, flag: TalentFlag = "talent.core"): Promise<TalentContext> {
  const disabled = globallyDisabled(process.env);
  if (!talentGloballyEnabled(process.env) || disabled.has("talent.core") || disabled.has(flag)) throw new TalentError("TALENT_DISABLED");
  const ctx = await getTalentContext(organizationId);
  if (!ctx) throw new TalentError("TALENT_FORBIDDEN");
  if (!isTalentFeatureEnabled(flag, process.env, ctx.flags)) throw new TalentError("TALENT_DISABLED");
  if (!can(ctx.role, permission)) throw new TalentError("TALENT_FORBIDDEN");
  return ctx;
}

/** RLS-bound stage move with optimistic concurrency and idempotency (request id). */
export async function moveApplication(organizationId: string, input: MoveApplicationInput): Promise<MoveApplicationResult> {
  await requireTalent(organizationId, "applications.move", "talent.pipeline");
  if (!isUuid(input.applicationId) || !isUuid(input.requestId) || !Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1) {
    throw new TalentError("TALENT_INVALID_INPUT");
  }
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc(TALENT_RPC.moveApplication, {
    p_application: input.applicationId, p_expected_version: input.expectedVersion,
    p_to_stage: input.toStage, p_request_id: input.requestId,
  });
  if (error) throw new TalentError(talentErrorFromDb(error.message));
  return data as MoveApplicationResult;
}

/**
 * Server-only candidate claim: links the verified session user to a candidate record whose
 * email equals the user's confirmed auth email. Idempotent; the primary key prevents a second
 * user from claiming the same candidate.
 */
export async function claimCandidate(organizationId: string, candidateId: string): Promise<void> {
  if (!isUuid(organizationId) || !isUuid(candidateId)) throw new TalentError("TALENT_INVALID_INPUT");
  const { data: { user } } = await getServerUser();
  if (!user?.email || !user.email_confirmed_at) throw new TalentError("TALENT_FORBIDDEN");
  const admin = createAdminSupabase();
  const { data: candidate } = await admin.from("talent_candidates").select("email")
    .eq("organization_id", organizationId).eq("id", candidateId).maybeSingle();
  if (!candidate || candidate.email !== user.email.toLowerCase()) throw new TalentError("TALENT_FORBIDDEN");
  const { error } = await admin.schema("talent_private").from("candidate_links")
    .upsert({ organization_id: organizationId, candidate_id: candidateId, user_id: user.id },
      { onConflict: "organization_id,candidate_id", ignoreDuplicates: true });
  if (error) throw new TalentError(talentErrorFromDb(error.message));
  const { data: link } = await admin.schema("talent_private").from("candidate_links").select("user_id")
    .eq("organization_id", organizationId).eq("candidate_id", candidateId).maybeSingle();
  if (link?.user_id !== user.id) throw new TalentError("TALENT_FORBIDDEN");
}
