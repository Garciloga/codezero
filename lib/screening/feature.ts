/**
 * Screening Background release gate. Off unless GARCILOGA_SCREENING_BACKGROUND=1:
 * legal review (MX) and the evidence retention policy after consent withdrawal
 * are owner decisions still pending.
 */
export function screeningEnabled(): boolean {
  return process.env.GARCILOGA_SCREENING_BACKGROUND === "1";
}

export const SCREENING_CHECK_TYPES = [
  "identity", "curp", "nss", "imss_weeks", "employment", "references",
  "education", "professional_license", "certifications", "work_authorization",
  "declared_address", "clarifications",
] as const;
export type ScreeningCheckType = (typeof SCREENING_CHECK_TYPES)[number];

export const SCREENING_CHECK_STATES = [
  "not_started", "awaiting_candidate", "in_review", "verified", "inconclusive", "disputed", "not_applicable",
] as const;
export const SCREENING_EVIDENCE_SOURCES = [
  "candidate_document", "official_portal", "reference_contact", "professional_record", "interview", "other",
] as const;

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TOKEN_RE = /^[a-f0-9]{64}$/;
