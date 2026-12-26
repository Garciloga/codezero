import "server-only";
import { createServerSupabase, getServerUser } from "../../supabase-server";
import { createAdminSupabase } from "../../admin";
import { isUuid } from "../../workspace-sandbox";
import { isTalentFeatureEnabled, TalentError } from "../core/index";
import type { PortalData } from "./model";
import {integrationEnabled} from "../integration/policy.ts";
import {developmentEnvironmentEnabled} from "../development/model.ts";
async function collect<T>(
  read: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const result: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await read(offset, offset + 499);
    if (error) throw new TalentError("TALENT_NOT_FOUND");
    result.push(...(data ?? []));
    if (!data || data.length < 500) return result;
  }
}

export async function candidateContext(organizationId: string) {
  if (!isUuid(organizationId)) throw new TalentError("TALENT_NOT_FOUND");
  if (process.env.TALENT_ENABLED !== "1")
    throw new TalentError("TALENT_DISABLED");
  const {
    data: { user },
  } = await getServerUser();
  if (!user?.email_confirmed_at) throw new TalentError("TALENT_FORBIDDEN");
  const db = await createServerSupabase();
  // Config-only privileged read. Candidate data always uses the verified user's RLS client.
  const { data: flags, error } = await createAdminSupabase()
    .from("talent_feature_flags")
    .select("flag,enabled")
    .eq("organization_id", organizationId);
  if (
    error ||
    !isTalentFeatureEnabled("talent.candidate_portal", process.env, flags ?? [])
  )
    throw new TalentError("TALENT_DISABLED");
  const { data: account } = await db
    .from("profiles")
    .select("status")
    .eq("id", user.id)
    .maybeSingle();
  if (account?.status !== "active") throw new TalentError("TALENT_FORBIDDEN");
  const { data: profile, error: profileError } = await db
    .from("talent_candidate_profiles")
    .select("candidate_id,full_name,headline,skills,experience")
    .eq("organization_id", organizationId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (profileError) throw new TalentError("TALENT_NOT_FOUND");
  return {
    db,
    user,
    organizationId,
    profile: profile as PortalData["profile"],
    flags: flags ?? [],
  };
}
export async function portalData(
  ctx: Awaited<ReturnType<typeof candidateContext>>,
): Promise<PortalData> {
  const empty: PortalData = {
    profile: null,
    offersEnabled: integrationEnabled(process.env) && process.env.TALENT_HIRING_ENABLED === "1" && isTalentFeatureEnabled("talent.integration",process.env,ctx.flags) && isTalentFeatureEnabled("talent.offers",process.env,ctx.flags),
    developmentEnabled: developmentEnvironmentEnabled(process.env) && isTalentFeatureEnabled("talent.outcomes",process.env,ctx.flags),
    vacancies: [],
    applications: [],
    interviews: [],
    documents: [],
    tasks: [],
    submissions: [],
    messages: [],
    preferences: [],
    consents: [],
    privacyRequests: [],
  };
  if (!ctx.profile) return empty;
  const applications = await collect((from, to) =>
    ctx.db
      .from("talent_applications")
      .select("id,vacancy_id,stage,version,created_at,updated_at")
      .eq("organization_id", ctx.organizationId)
      .eq("candidate_id", ctx.profile!.candidate_id)
      .order("id")
      .range(from, to),
  );
  const applicationIds = applications.map((a) => a.id);
  const queries = [
    [
      "vacancies",
      "talent_candidate_vacancies",
      "vacancy_id,title,description,location,modality,required_skills",
    ],
    [
      "interviews",
      "talent_interviews",
      "id,application_id,kind,scheduled_at,duration_minutes,status",
    ],
    ["documents", "talent_candidate_documents", "id,name,kind,created_at"],
    [
      "tasks",
      "talent_candidate_tasks",
      "id,application_id,title,instructions,due_at,closed",
    ],
    [
      "submissions",
      "talent_candidate_submissions",
      "id,task_id,response,submitted_at",
    ],
    ["messages", "talent_candidate_messages", "id,body,direction,created_at"],
    [
      "preferences",
      "talent_candidate_preferences",
      "scope,granted,recorded_at",
    ],
    ["consents", "talent_consent_state", "purpose,granted,recorded_at"],
    [
      "privacyRequests",
      "talent_candidate_privacy_requests",
      "id,kind,status,created_at",
    ],
  ] as const;
  const entries = await Promise.all(
    queries.map(async ([key, table, columns]) => {
      if (((key === "interviews" || key === "tasks") && !applicationIds.length) || (key === "vacancies" && !applications.length))
        return [key, []];
      const data = await collect((from, to) => {
        let query = ctx.db
          .from(table)
          .select(columns)
          .eq("organization_id", ctx.organizationId);
        if (key === "vacancies") query = query.eq("published", true).in("vacancy_id", [...new Set(applications.map(a => a.vacancy_id))]);
        else if (key === "interviews" || key === "tasks")
          query = query.in("application_id", applicationIds);
        else query = query.eq("candidate_id", ctx.profile!.candidate_id);
        return query
          .order(
            key === "vacancies"
              ? "vacancy_id"
              : key === "consents"
                ? "purpose"
                : "id",
          )
          .range(from, to);
      });
      return [key, data];
    }),
  );
  return {
    ...empty,
    ...Object.fromEntries(entries),
    profile: ctx.profile,
    applications,
  };
}
