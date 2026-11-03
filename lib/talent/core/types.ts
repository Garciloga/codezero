// Talent shared contract v1. Mirrors supabase/migrations/20261105090000_talent_foundation.sql.
// Changing anything here is a contract change: bump TALENT_CONTRACT_VERSION and update the
// migration + scripts/talent-foundation-db-check.mjs in the same PR (front 01 owns this file).
export const TALENT_CONTRACT_VERSION = "1.0.0" as const;

export type Uuid = string;
export type IsoDateTime = string;
export type IsoDate = string;
export type CurrencyCode = string; // ISO-4217, upper case
export type Cents = number;

export const TALENT_ROLES = ["owner", "recruiter", "hiring_manager"] as const;
export type TalentStaffRole = (typeof TALENT_ROLES)[number];
/** "candidate" is not a staff role: it is derived from a server-written candidate link. */
export type TalentActorRole = TalentStaffRole | "candidate";

export const APPLICATION_STAGES = [
  "sourced", "screening", "interview", "assessment", "shortlisted", "offer", "hired", "rejected", "withdrawn",
] as const;
export type ApplicationStage = (typeof APPLICATION_STAGES)[number];

export const CONSENT_PURPOSES = ["processing", "sharing_with_client", "talent_pool", "assessments", "marketing"] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

export type ClientStatus = "active" | "paused" | "archived";
export type VacancyStatus = "draft" | "open" | "on_hold" | "filled" | "cancelled";
export type CandidateSource = "manual" | "referral" | "job_board" | "career_site" | "import";
export type InterviewKind = "screening" | "technical" | "cultural" | "client" | "final";
export type InterviewStatus = "scheduled" | "completed" | "cancelled" | "no_show";
export type Recommendation = "strong_yes" | "yes" | "no" | "strong_no";
export type EvidenceKind = "cv" | "portfolio" | "work_sample" | "reference" | "certificate" | "note";
export type ShortlistStatus = "draft" | "sent" | "reviewed" | "closed";
export type ClientFeedback = "advance" | "hold" | "decline";
export type OfferStatus = "draft" | "sent" | "accepted" | "declined" | "expired" | "withdrawn";
export type PlacementStatus = "active" | "replaced" | "refunded" | "closed";
export type WarrantyStatus = "active" | "claimed" | "fulfilled" | "expired" | "void";
export type OutcomeCheckpoint = "day_30" | "day_60" | "day_90" | "day_180" | "day_365";
export type SubscriptionPlan = "starter" | "growth" | "agency" | "enterprise";
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled" | "paused";
export type BillingEventKind = "subscription_invoice" | "placement_fee" | "warranty_credit" | "refund" | "adjustment";

interface TenantRow { id: Uuid; organization_id: Uuid }

export interface TalentClient extends TenantRow { name: string; status: ClientStatus; created_by: Uuid | null; created_at: IsoDateTime; updated_at: IsoDateTime }
export interface TalentVacancy extends TenantRow {
  client_id: Uuid; title: string; status: VacancyStatus; openings: number;
  salary_min_cents: Cents | null; salary_max_cents: Cents | null; currency: CurrencyCode;
  version: number; created_by: Uuid | null; created_at: IsoDateTime; updated_at: IsoDateTime;
}
export interface TalentVacancyMember { organization_id: Uuid; vacancy_id: Uuid; user_id: Uuid; created_at: IsoDateTime }
export interface TalentCandidate extends TenantRow {
  full_name: string; email: string; phone: string | null; source: CandidateSource;
  created_by: Uuid | null; created_at: IsoDateTime; updated_at: IsoDateTime;
}
export interface TalentConsent extends TenantRow {
  candidate_id: Uuid; purpose: ConsentPurpose; granted: boolean; policy_version: string; recorded_by: Uuid | null; recorded_at: IsoDateTime;
}
export interface TalentConsentState { organization_id: Uuid; candidate_id: Uuid; purpose: ConsentPurpose; granted: boolean; policy_version: string; recorded_at: IsoDateTime }
export interface TalentApplication extends TenantRow {
  vacancy_id: Uuid; candidate_id: Uuid; stage: ApplicationStage; version: number; last_request_id: Uuid | null;
  created_by: Uuid | null; created_at: IsoDateTime; updated_at: IsoDateTime;
}
export interface TalentPipelineEvent {
  id: number; organization_id: Uuid; application_id: Uuid; from_stage: ApplicationStage | null; to_stage: ApplicationStage;
  version: number; actor_id: Uuid | null; request_id: Uuid | null; occurred_at: IsoDateTime;
}
export interface TalentInterview extends TenantRow {
  application_id: Uuid; interviewer_id: Uuid | null; kind: InterviewKind; scheduled_at: IsoDateTime;
  duration_minutes: number; status: InterviewStatus; created_at: IsoDateTime;
}
export interface TalentAssessment extends TenantRow {
  application_id: Uuid; interview_id: Uuid | null; author_id: Uuid; competency: string;
  score: number | null; recommendation: Recommendation | null; notes: string | null; created_at: IsoDateTime;
}
export interface TalentEvidence extends TenantRow {
  application_id: Uuid; assessment_id: Uuid | null; kind: EvidenceKind; storage_path: string | null;
  candidate_visible: boolean; submitted_by: Uuid | null; created_at: IsoDateTime;
}
export interface TalentShortlist extends TenantRow { vacancy_id: Uuid; status: ShortlistStatus; sent_at: IsoDateTime | null; created_by: Uuid | null; created_at: IsoDateTime }
export interface TalentShortlistItem { organization_id: Uuid; shortlist_id: Uuid; application_id: Uuid; position: number; client_feedback: ClientFeedback | null }
export interface TalentOffer extends TenantRow {
  application_id: Uuid; status: OfferStatus; salary_cents: Cents; currency: CurrencyCode;
  start_date: IsoDate | null; expires_at: IsoDateTime | null; responded_at: IsoDateTime | null; created_at: IsoDateTime;
}
export interface TalentPlacement extends TenantRow { application_id: Uuid; offer_id: Uuid; start_date: IsoDate; fee_cents: Cents; currency: CurrencyCode; status: PlacementStatus; created_at: IsoDateTime }
export interface TalentWarranty extends TenantRow { placement_id: Uuid; ends_on: IsoDate; status: WarrantyStatus; claimed_at: IsoDateTime | null; claim_reason: string | null }
export interface TalentOutcome extends TenantRow { placement_id: Uuid; checkpoint: OutcomeCheckpoint; retained: boolean; performance_rating: number | null; recorded_at: IsoDateTime }
export interface TalentSubscription {
  organization_id: Uuid; plan: SubscriptionPlan; status: SubscriptionStatus; provider_customer_id: string | null;
  provider_subscription_id: string | null; current_period_end: IsoDateTime | null; last_provider_event_at: IsoDateTime | null; updated_at: IsoDateTime;
}
export interface TalentBillingEvent extends TenantRow {
  kind: BillingEventKind; amount_cents: Cents; currency: CurrencyCode; placement_id: Uuid | null; provider_event_id: string | null; occurred_at: IsoDateTime;
}

/** Table names as exposed through PostgREST. talent_private.* is never reachable from clients. */
export const TALENT_TABLES = {
  clients: "talent_clients", vacancies: "talent_vacancies", vacancyMembers: "talent_vacancy_members",
  candidates: "talent_candidates", consents: "talent_consents", consentState: "talent_consent_state",
  applications: "talent_applications", pipelineEvents: "talent_pipeline_events", interviews: "talent_interviews",
  assessments: "talent_assessments", evidence: "talent_evidence", shortlists: "talent_shortlists",
  shortlistItems: "talent_shortlist_items", offers: "talent_offers", placements: "talent_placements",
  warranties: "talent_warranties", outcomes: "talent_outcomes", subscriptions: "talent_subscriptions",
  billingEvents: "talent_billing_events", featureFlags: "talent_feature_flags",
} as const;

export const TALENT_RPC = { moveApplication: "talent_move_application_v1" } as const;
export interface MoveApplicationInput { applicationId: Uuid; expectedVersion: number; toStage: ApplicationStage; requestId: Uuid }
export interface MoveApplicationResult { id: Uuid; stage: ApplicationStage; version: number; replay: boolean }
