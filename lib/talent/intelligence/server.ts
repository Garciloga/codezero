import "server-only";
import { requireTalent } from "../server/authz";
import { createServerSupabase } from "../../supabase-server";
import { readWorkspacePages } from "../../workspace-pages";
import {
  ENGINE_VERSION,
  type Scope,
  type RecruitingData,
  type Snapshot,
  type Scenario,
} from "./engine";
import type { IntelligenceDependencies, StoredScenario } from "./http";

function checked<T>(result: {
  data: T | null;
  error: unknown;
}): NonNullable<T> {
  if (result.error || result.data === null || result.data === undefined)
    throw Error("INTELLIGENCE_UNAVAILABLE");
  return result.data as NonNullable<T>;
}
/** Owner-only until the shared contract defines a dedicated intelligence permission. All reads use session RLS. */
export function intelligenceDependencies(): IntelligenceDependencies {
  let actor = "";
  return {
    async authorize(org) {
      if (process.env.TALENT_INTELLIGENCE_ENABLED !== "1")
        throw Error("TALENT_DISABLED");
      const ctx = await requireTalent(org, "billing.read", "talent.intelligence");
      if (
        ctx.role !== "owner" ||
        !ctx.flags.some((f) => f.flag === "talent.intelligence" && f.enabled)
      )
        throw Error("TALENT_FORBIDDEN");
      actor = ctx.userId;
    },
    async client(scope) {
      const db = await createServerSupabase();
      const r = await db
        .from("talent_clients")
        .select("id")
        .eq("organization_id", scope.organizationId)
        .eq("id", scope.clientId)
        .eq("status", "active")
        .maybeSingle();
      if (r.error) throw Error("INTELLIGENCE_UNAVAILABLE");
      return !!r.data;
    },
    async recruiting(scope) {
      const db = await createServerSupabase();
      // Paginate instead of silently accepting the PostgREST 1000-row default.
      const vacancies = checked(
        await readWorkspacePages<RecruitingData["vacancies"][number]>((a, b) =>
          db
            .from("talent_vacancies")
            .select(
              "id,organization_id,client_id,status,openings,salary_min_cents,salary_max_cents,currency,created_at,updated_at",
            )
            .eq("organization_id", scope.organizationId)
            .eq("client_id", scope.clientId)
            .order("id")
            .range(a, b),
        ),
      );
      // Per-vacancy pages avoid an unbounded IN filter and preserve the client boundary.
      const applications: RecruitingData["applications"] = [],
        events: RecruitingData["events"] = [];
      for (const v of vacancies) {
        const rows = checked(
          await readWorkspacePages<RecruitingData["applications"][number]>(
            (a, b) =>
              db
                .from("talent_applications")
                .select("id,organization_id,vacancy_id,stage,created_at")
                .eq("organization_id", scope.organizationId)
                .eq("vacancy_id", v.id)
                .order("id")
                .range(a, b),
          ),
        );
        applications.push(...rows);
        for (const app of rows)
          events.push(
            ...checked(
              await readWorkspacePages<RecruitingData["events"][number]>(
                (a, b) =>
                  db
                    .from("talent_pipeline_events")
                    .select(
                      "organization_id,application_id,to_stage,occurred_at",
                    )
                    .eq("organization_id", scope.organizationId)
                    .eq("application_id", app.id)
                    .order("id")
                    .range(a, b),
              ),
            ),
          );
      }
      return { vacancies, applications, events };
    },
    async history(scope) {
      const db = await createServerSupabase();
      return checked(
        await db
          .from("talent_intelligence_scenarios")
          .select("id,created_at,engine_version")
          .eq("organization_id", scope.organizationId)
          .eq("client_id", scope.clientId)
          .order("created_at", { ascending: false })
          .limit(50),
      );
    },
    async find(scope, id) {
      const db = await createServerSupabase();
      const r = await db
        .from("talent_intelligence_scenarios")
        .select("id,created_at,engine_version,snapshot,scenario")
        .eq("organization_id", scope.organizationId)
        .eq("client_id", scope.clientId)
        .eq("id", id)
        .maybeSingle();
      if (r.error) throw Error("INTELLIGENCE_UNAVAILABLE");
      return r.data as StoredScenario | null;
    },
    async save(scope: Scope, snapshot: Snapshot, scenario: Scenario) {
      const db = await createServerSupabase();
      const row = checked<{ id: string }>(
        await db
          .from("talent_intelligence_scenarios")
          .insert({
            organization_id: scope.organizationId,
            client_id: scope.clientId,
            created_by: actor,
            engine_version: ENGINE_VERSION,
            snapshot,
            scenario,
          })
          .select("id")
          .single(),
      );
      return row.id;
    },
    async auditExport(scope, id) {
      const db = await createServerSupabase();
      const r = await db
        .from("talent_intelligence_exports")
        .insert({
          organization_id: scope.organizationId,
          client_id: scope.clientId,
          scenario_id: id,
          created_by: actor,
        });
      if (r.error) throw Error("INTELLIGENCE_UNAVAILABLE");
    },
  };
}
