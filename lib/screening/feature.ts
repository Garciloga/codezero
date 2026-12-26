/**
 * Screening Background release gate. Off unless GARCILOGA_SCREENING_BACKGROUND=1.
 * Owner decision, 2026-12-26: it stays on in production and the pending release review is
 * closed by the owner. That is a business decision, not a legal opinion on file. Record checks
 * (SENSITIVE_CHECK_TYPES) still require each company's own recorded legal review.
 */
export function screeningEnabled(): boolean {
  return process.env.GARCILOGA_SCREENING_BACKGROUND === "1";
}

export const SCREENING_CHECK_TYPES = [
  "identity", "curp", "nss", "imss_weeks", "employment", "references",
  "education", "professional_license", "certifications", "work_authorization",
  "declared_address", "clarifications",
  // Screening 360 (20261215090000): international identity, academic degree and record checks.
  "national_id", "passport", "foreign_resident_id", "academic_degree",
  "criminal_record", "judicial_record", "police_record", "administrative_record",
] as const;
/** Record checks need a jurisdiction policy with a recorded legal review; never a default. */
export const SENSITIVE_CHECK_TYPES = ["criminal_record", "judicial_record", "police_record", "administrative_record"] as const;
export type ScreeningCheckType = (typeof SCREENING_CHECK_TYPES)[number];

export const SCREENING_CHECK_STATES = [
  "not_started", "awaiting_candidate", "in_review", "pending_external", "verified", "declared_only", "discrepant",
  "inconclusive", "disputed", "not_applicable",
] as const;
export const SCREENING_EVIDENCE_SOURCES = [
  "candidate_document", "official_portal", "reference_contact", "professional_record", "interview", "other",
  "authorized_provider", "institution_confirmation", "official_document",
] as const;

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TOKEN_RE = /^[a-f0-9]{64}$/;
