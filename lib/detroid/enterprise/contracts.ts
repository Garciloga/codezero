import type { Command, Metrics, Scenario } from '../engine.ts';

/** All identifiers refer to Garciloga's existing profiles, organizations and memberships. */
export type LaboratoryPermission = 'read' | 'edit' | 'review' | 'publish' | 'assign';
export type EditorialState = 'draft' | 'validated' | 'in_review' | 'published' | 'archived';
export type OrganizationRole = 'owner' | 'admin' | 'manager' | 'supervisor' | 'learner';
export type ScopedResource = { organizationId: string; teamId?: string | null };
export type RevisionCommand = { requestId: string; expectedRevision: number };

/** Loaded afresh by a trusted server adapter; NEVER sourced from an HTTP request body. */
export type LaboratoryAccessSnapshot = {
  profile: { id: string; status: string } | null;
  organization: { id: string; active: boolean } | null;
  membership: {
    organizationId: string;
    userId: string;
    role: string;
    active: boolean;
  } | null;
  /** Future dedicated lab grants, not the unrelated can_brand / can_view team flags. */
  laboratoryGrants: readonly {
    organizationId: string;
    userId: string;
    permission: LaboratoryPermission;
    teamId: string | null;
    active: boolean;
  }[];
};
export interface LaboratoryAccessSource {
  /** Must validate the current profile, organization, membership and grant on every operation. */
  loadAccessSnapshot(userId: string, organizationId: string): Promise<LaboratoryAccessSnapshot | null>;
}

/** Fictional cases only. Raw personal/company production data are out of scope. */
export type SimulatedCompany = {
  name: string;
  sector: string;
  context: string;
  challenges: string[];
  resources: string[];
  objectives: string[];
  dataClassification: 'synthetic';
};
export type SimulatedCompanyInput = {
  name: unknown;
  sector: unknown;
  context: unknown;
  challenges: unknown;
  resources: unknown;
  objectives: unknown;
};
export type CorporateLaboratory = ScopedResource & {
  id: string;
  simulatedCompany: SimulatedCompany;
  revision: number;
  updatedBy: string;
};

/** Approved template points to the shared Detroid engine; never replicate replay/scoring. */
export type TemplateReference = { id: string; version: number; approved: true };
export type ScenarioActor = { id: string; fictionalRole: string; goal: string };
export type ScenarioConstraint = { id: string; description: string };
export type EditorialRubric = {
  id: string;
  criterion: string;
  evidenceToReview: string;
  /** Human evaluates the evidence. This is not a competency award or score. */
  requiresHumanReview: true;
};
export type CorporateScenarioVersion = ScopedResource & {
  id: string;
  version: number;
  template: TemplateReference;
  scenario: Scenario;
  actors: ScenarioActor[];
  constraints: ScenarioConstraint[];
  rubrics: EditorialRubric[];
  state: EditorialState;
  revision: number;
  contentHash: string;
  publishedAt: string | null;
  approvedBy: string | null;
};

export type LaboratoryAssignment = ScopedResource & {
  id: string;
  scenarioId: string;
  scenarioVersion: number;
  participantIds: string[];
  participantRoles: Record<string, string>;
  status: 'pending' | 'active' | 'closed';
  revision: number;
};
export type TeamDecision = {
  assignmentId: string;
  participantId: string;
  /** Shared Detroid Command, not a parallel decision engine. */
  command: Command;
  teamRevision: number;
  requestId: string;
};
export type TeamConsequence = {
  assignmentId: string;
  participantId: string;
  requestId: string;
  eventSequence: number;
  sharedMetrics: Metrics;
};
export type CorporateReview = ScopedResource & {
  assignmentId: string;
  reviewerId: string;
  submittedAt: string;
  deliverables: { id: string; description: string }[];
  learningNotes: string[];
  suggestedDevelopmentActions: string[];
  /** Never automatically certify or assign competence. */
  conclusion: 'requires_changes' | 'reviewed';
};
export type AggregateMetric = {
  key: 'participation' | 'coverage' | 'decision_trend' | 'scenario_trend';
  numerator: number;
  denominator: number;
  /** Used only for aggregation after a privacy threshold has been enforced. */
  population: number;
};
