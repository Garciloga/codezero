/** Reference-only adapters: source owners retain transcripts, rubrics and evaluations. */
export interface SourceScope {
  organizationId: string;
  applicationId: string;
}
export interface EvidenceCard {
  source: "05" | "06";
  sourceId: string;
  applicationId: string;
  sourceVersion: string;
  rubricVersion: string;
  provenance: string;
  humanReviewer: string;
  limits: string[];
  synthetic: boolean;
}
// The 05 projection is the already-authorized exportClient result. Do not accept dossier().
export function assessmentCard(
  scope: SourceScope,
  revisionId: string,
  exported: {
    applicationId: string;
    evaluationVersion: number;
    rubricVersion: string;
    status: string;
    exportId: string;
    notice: string;
  },
  reviewer: string,
): EvidenceCard {
  if (
    exported.applicationId !== scope.applicationId ||
    exported.status !== "human_validated" ||
    !Number.isSafeInteger(exported.evaluationVersion) ||
    !exported.rubricVersion ||
    !exported.exportId ||
    !reviewer
  )
    throw Error("TALENT_FORBIDDEN");
  return {
    source: "05",
    sourceId: revisionId,
    applicationId: scope.applicationId,
    sourceVersion: String(exported.evaluationVersion),
    rubricVersion: exported.rubricVersion,
    provenance: exported.exportId,
    humanReviewer: reviewer,
    synthetic: false,
    limits: [
      exported.notice,
      "No raw answers, internal notes or private documents are shared.",
    ],
  };
}
// 06 remains an assessment.notes reference; no transcript or new scoring engine here.
export function simulationCard(
  scope: SourceScope,
  assessment: {
    id: string;
    organization_id: string;
    application_id: string;
    author_id: string;
    notes: string | null;
  },
): EvidenceCard {
  if (
    assessment.organization_id !== scope.organizationId ||
    assessment.application_id !== scope.applicationId ||
    !assessment.notes ||
    assessment.notes.length > 8000
  )
    throw Error("TALENT_FORBIDDEN");
  const a = JSON.parse(assessment.notes);
  if (
    a.schema !== "talent.simulation.evidence.v1" ||
    a.organizationId !== scope.organizationId ||
    a.applicationId !== scope.applicationId ||
    a.synthetic !== true ||
    a.simulation?.id !== assessment.id ||
    !a.simulation?.version ||
    a.review?.reviewerId !== assessment.author_id ||
    typeof a.review?.rationale !== "string" ||
    !a.review.rationale.trim() ||
    !a.rubric ||
    !a.fingerprints
  )
    throw Error("TALENT_FORBIDDEN");
  return {
    source: "06",
    sourceId: assessment.id,
    applicationId: scope.applicationId,
    sourceVersion: String(a.simulation.version),
    rubricVersion: JSON.stringify(a.rubric),
    provenance: JSON.stringify(a.fingerprints),
    humanReviewer: assessment.author_id,
    synthetic: true,
    limits: [
      "Synthetic simulation; experimental rubric pending editorial verification.",
      "Human-reviewed observation; no automatic hiring decision or predictive validity.",
    ],
  };
}
