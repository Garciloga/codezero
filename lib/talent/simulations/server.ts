import "server-only";
import { requireTalent } from "../server/authz.ts";
import { createServerSupabase } from "../../supabase-server";
import { TalentError, talentErrorFromDb } from "../core/index.ts";
import { evidenceArtifact } from "./evidence.ts";
import { reviewedReport, type Review, type Simulation } from "./adapter.ts";

export async function simulationScope(
  organizationId: string,
  applicationId: string,
) {
  if (
    process.env.TALENT_SIMULATIONS_ENABLED !== "1" ||
    process.env.TALENT_SIMULATIONS_EDITORIAL_APPROVED !== "1"
  )
    throw new TalentError("TALENT_DISABLED");
  const ctx = await requireTalent(
    organizationId,
    "assessments.write",
    "talent.assessments",
  );
  const db = await createServerSupabase();
  const { data, error } = await db
    .from("talent_applications")
    .select("id,candidate_id")
    .eq("organization_id", organizationId)
    .eq("id", applicationId)
    .maybeSingle();
  if (error || !data) throw new TalentError("TALENT_NOT_FOUND");
  const { data: consent, error: consentError } = await db
    .from("talent_consent_state")
    .select("granted")
    .eq("organization_id", organizationId)
    .eq("purpose", "assessments")
    .eq("candidate_id", data.candidate_id)
    .maybeSingle();
  if (consentError || consent?.granted !== true)
    throw new TalentError("TALENT_FORBIDDEN");
  return { ctx, db };
}

/** Existing assessment is the Evidence Room artefact. Single INSERT is atomic and retryable by UUID.
 * No educational table, service client, or mutable assessment update is used.
 */
export async function persistSimulation(
  organizationId: string,
  applicationId: string,
  sim: Simulation,
  review: Review,
) {
  const { ctx, db } = await simulationScope(organizationId, applicationId);
  const row = evidenceArtifact(
    sim,
    { ...review, reviewerId: ctx.userId },
    organizationId,
    applicationId,
  );
  const { error } = await db.from("talent_assessments").insert(row);
  if (error) {
    if (error.code !== "23505")
      throw new TalentError(talentErrorFromDb(error.message));
    const { data: existing } = await db
      .from("talent_assessments")
      .select("notes")
      .eq("organization_id", organizationId)
      .eq("application_id", applicationId)
      .eq("id", row.id)
      .maybeSingle();
    if (existing?.notes !== row.notes)
      throw new TalentError("TALENT_IDEMPOTENCY_CONFLICT");
  }
  return {
    assessmentId: row.id,
    score: row.score,
    evidenceRoom: {
      kind: "assessment",
      schema: "talent.simulation.evidence.v1",
    },
  };
}

export async function loadSimulation(
  organizationId: string,
  applicationId: string,
  assessmentId: string,
) {
  const { db } = await simulationScope(organizationId, applicationId);
  const { data, error } = await db
    .from("talent_assessments")
    .select("notes")
    .eq("organization_id", organizationId)
    .eq("application_id", applicationId)
    .eq("id", assessmentId)
    .maybeSingle();
  if (error || !data?.notes) throw new TalentError("TALENT_NOT_FOUND");
  const artifact = JSON.parse(data.notes);
  if (
    artifact.schema !== "talent.simulation.evidence.v1" ||
    artifact.organizationId !== organizationId ||
    artifact.applicationId !== applicationId
  )
    throw new TalentError("TALENT_NOT_FOUND");
  const report = reviewedReport(artifact.simulation, artifact.review);
  if (
    JSON.stringify(report.fingerprints) !==
      JSON.stringify(artifact.fingerprints) ||
    report.rubric !== artifact.rubric
  )
    throw new TalentError("TALENT_VERSION_CONFLICT");
  return report;
}
