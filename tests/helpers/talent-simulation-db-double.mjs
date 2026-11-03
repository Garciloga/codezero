import { TalentError } from "../../lib/talent/core/errors.ts";
export const fixture = {
  role: "recruiter",
  organizationId: "org-a",
  applicationId: "app-a",
  candidateId: "candidate-a",
  userId: "staff-a",
  consent: true,
  enabled: true,
  rows: new Map(),
};
export async function requireTalent(org) {
  if (!fixture.enabled) throw new TalentError("TALENT_DISABLED");
  if (
    org !== fixture.organizationId ||
    !["owner", "recruiter", "hiring_manager"].includes(fixture.role)
  )
    throw new TalentError("TALENT_FORBIDDEN");
  return { organizationId: org, userId: fixture.userId, role: fixture.role };
}
export async function createServerSupabase() {
  return {
    from(table) {
      const filters = {};
      const query = {
        select() {
          return query;
        },
        eq(k, v) {
          filters[k] = v;
          return query;
        },
        async maybeSingle() {
          if (filters.organization_id !== fixture.organizationId)
            return { data: null, error: null };
          if (table === "talent_applications")
            return {
              data:
                filters.id === fixture.applicationId
                  ? {
                      id: fixture.applicationId,
                      candidate_id: fixture.candidateId,
                    }
                  : null,
              error: null,
            };
          if (table === "talent_consent_state")
            return {
              data:
                fixture.role === "hiring_manager"
                  ? null
                  : { granted: fixture.consent },
              error: null,
            };
          if (table === "talent_assessments")
            return { data: fixture.rows.get(filters.id) ?? null, error: null };
          throw new Error("Unexpected table access " + table);
        },
        async insert(row) {
          if (table !== "talent_assessments")
            throw new Error("Unexpected write " + table);
          if (fixture.rows.has(row.id))
            return { error: { code: "23505", message: "duplicate" } };
          fixture.rows.set(row.id, structuredClone(row));
          return { error: null };
        },
      };
      return query;
    },
  };
}
