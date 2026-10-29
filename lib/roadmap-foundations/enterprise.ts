import type { ConsentRecord, EvidenceReference, OrganizationOwned, Revisioned } from "./contracts";

export interface EnterpriseLearningPlan extends OrganizationOwned, Revisioned {
  readonly id: string;
  readonly title: string;
  readonly positionId: string;
  readonly assigneeUserIds: readonly string[];
  readonly supervisorUserId: string;
  readonly dueAt: string | null;
  readonly approvedAt: string | null;
}

export interface InternalCredential extends OrganizationOwned {
  readonly id: string;
  readonly subjectUserId: string;
  readonly competencyId: string;
  readonly verifierUserId: string;
  readonly evidence: readonly EvidenceReference[];
  readonly issuedAt: string;
  readonly expiresAt: string | null;
  readonly revokedAt: string | null;
}

export interface HumanFeedbackDraft extends OrganizationOwned {
  readonly subjectUserId: string;
  readonly reviewerUserId: string;
  readonly mode: "mentor" | "180" | "360";
  readonly consent: ConsentRecord;
  readonly confidential: true;
  readonly reviewedAt: string | null;
}

export interface ImpactMeasurementDraft extends OrganizationOwned {
  readonly metricKey: string;
  readonly baselineStartAt: string;
  readonly baselineEndAt: string;
  readonly reviewPeriodStartAt: string;
  readonly reviewPeriodEndAt: string;
  readonly cohortSize: number;
  readonly methodology: string;
  readonly ownerApproved: boolean;
}

/** There is no persistence, automatic promotion, or access grant in this file. */
export const ENTERPRISE_FOUNDATION_RELEASED = false as boolean;
