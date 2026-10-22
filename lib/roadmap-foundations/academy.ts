import type { EvidenceReference, Locale, Revisioned } from "./contracts";

export type LearningUnitKind = "microlesson" | "simulation" | "lab" | "workshop";
export interface AcademicContentDraft extends Revisioned {
  readonly id: string;
  readonly positionId: string;
  readonly kind: LearningUnitKind;
  readonly locale: Locale;
  readonly subject: string;
  readonly reviewedBy: string | null;
  readonly publishedAt: string | null;
}

export interface RevisionedPracticeAttempt {
  readonly idempotencyKey: string;
  readonly actorUserId: string;
  readonly contentId: string;
  readonly contentRevision: number;
  readonly attemptedAt: string;
  readonly evidence: readonly EvidenceReference[];
  readonly officialAssessmentId: string | null;
}

export interface ReviewPlanDraft {
  readonly actorUserId: string;
  readonly positionId: string;
  readonly sourceAttemptKeys: readonly string[];
  readonly recommendedUnitIds: readonly string[];
  readonly explanation: string;
  readonly nextReviewAt: string | null; // requires real attempt timestamp history
}

export interface RubricCriterionDraft {
  readonly id: string;
  readonly description: string;
  readonly maxPoints: number;
  readonly requiresHumanReview: boolean;
}

export interface AcademicReviewDecision {
  readonly contentId: string;
  readonly contentRevision: number;
  readonly reviewerUserId: string;
  readonly decision: "approve" | "changes_requested" | "reject";
  readonly reason: string;
  readonly reviewedAt: string;
}

/** Server evaluation / RLS / publication still need implementation by Claude. */
export const ACADEMY_FOUNDATION_RELEASED = false as boolean;
