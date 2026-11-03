import { reviewedReport, type Simulation, type Review } from "./adapter.ts";
/** Contract for front 05. Full report can be rendered from this versioned transcript. */
export function evidenceArtifact(
  sim: Simulation,
  review: Review,
  organizationId: string,
  applicationId: string,
) {
  const report = reviewedReport(sim, review);
  const artifact = {
    schema: "talent.simulation.evidence.v1",
    organizationId,
    applicationId,
    simulation: sim,
    review,
    fingerprints: report.fingerprints,
    rubric: report.rubric,
    synthetic: true,
  };
  const notes = JSON.stringify(artifact);
  if (notes.length > 8000) throw new Error("EVIDENCE_TOO_LARGE");
  return {
    id: sim.id,
    organization_id: organizationId,
    application_id: applicationId,
    author_id: review.reviewerId,
    competency: "simulation:" + sim.case,
    score: report.score,
    recommendation: null,
    notes,
  };
}
