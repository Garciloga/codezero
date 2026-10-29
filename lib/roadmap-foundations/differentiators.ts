import type { EvidenceReference, OrganizationOwned } from "./contracts";

export type DifferentiatorKey =
  | "mission_control" | "skillproof" | "career_gps" | "team_radar" | "scenario_studio";

export interface SkillProofDraft {
  readonly actorUserId: string;
  readonly organizationId: string | null;
  readonly competencyId: string;
  readonly evidence: readonly EvidenceReference[];
  readonly reviewerUserId: string | null;
  readonly humanValidationRequired: true;
}

export interface CareerGapDraft {
  readonly competencyId: string;
  readonly currentVerifiedLevel: number | null;
  readonly targetLevel: number;
  readonly supportingEvidence: readonly EvidenceReference[];
  readonly suggestedLearningIds: readonly string[];
  readonly explanation: string;
}

export interface TeamRadarDraft extends OrganizationOwned {
  readonly cohortCount: number;
  readonly aggregationKey: string;
  readonly suppressionApplied: boolean;
  readonly published: false;
}

export interface ScenarioStudioDraft {
  readonly positionId: string;
  readonly version: number;
  readonly decisions: readonly { readonly id: string; readonly choices: readonly string[] }[];
  readonly reviewedBy: string | null;
  readonly published: false;
}

export const DIFFERENTIATOR_FOUNDATION_RELEASED = false as boolean;
