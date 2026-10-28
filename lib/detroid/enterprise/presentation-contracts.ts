import {CORPORATE_ANALYTICS_CONTRACT} from './analytics.ts';
import {TEAM_RECOMMENDATIONS_CONTRACT} from './team-recommendations.ts';

/**
 * Index of corporate-laboratory outputs that maestro 4 may render. This front ships no UI:
 * each entry says what the payload is, how it is versioned, who may see it, and how to
 * present the states that look like "no data". Producers keep their own shapes; this index
 * only documents them, and tests/detroid-enterprise-presentation-contracts.test.mjs fails if
 * an entry drifts from the code.
 */
export type ContractVersioning =
  | {kind: 'contract_field'; field: 'contract'; value: string}
  | {kind: 'unversioned'; gap: string};
export type PresentationContract = {
  id: string;
  producer: string; // module#export that returns the payload
  payloadType: string; // exported TypeScript type
  versioning: ContractVersioning;
  audience: string;
  privacy: readonly string[];
  /** How to present states that must NOT be shown as zero, failure or a judgement. */
  presentation: readonly string[];
};

export const ENTERPRISE_PRESENTATION_CONTRACTS: readonly PresentationContract[] = Object.freeze([
  {
    id: 'enterprise.analytics',
    producer: 'lib/detroid/enterprise/analytics.ts#corporateAnalyticsService',
    payloadType: 'CorporateAnalyticsReport',
    versioning: {kind: 'contract_field', field: 'contract', value: CORPORATE_ANALYTICS_CONTRACT},
    audience: "Organization-wide laboratory 'read' (owner/admin or org-wide grant). Team grants are not enough.",
    privacy: ['k=5 on both the positive and the complementary population; denominators under 10 suppressed',
      'percentages rounded to 10; 0 % and 100 % suppressed', 'no team, role, person or scenario breakdowns'],
    presentation: ["status 'suppressed' => 'Datos insuficientes para proteger la privacidad', never 0 %",
      "trend 'suppressed' => no arrow; never 'flat'", 'hypotheticalParticipation is a labelled what-if, not a forecast'],
  },
  {
    id: 'enterprise.team-recommendations',
    producer: 'lib/detroid/enterprise/team-recommendations.ts#teamRecommendationService',
    payloadType: 'TeamRecommendationReport',
    versioning: {kind: 'contract_field', field: 'contract', value: TEAM_RECOMMENDATIONS_CONTRACT},
    audience: "Team-scoped laboratory 'review'.",
    privacy: ['derived only from human-written development actions in sealed reviews', 'k=5, 10 % rounding, max 5 items',
      'no person, reviewer, note, rationale or exact count'],
    presentation: ["status 'suppressed' => 'Datos insuficientes para proteger la privacidad'",
      'every item requires a human decision: never an assignment, enrolment or competency award',
      'v2 (integration branch) adds competencyKeys as formative context, not evidence'],
  },
  {
    id: 'enterprise.team-view',
    producer: 'lib/detroid/enterprise/team-simulation.ts#corporateTeamService.view',
    payloadType: 'ReturnType<corporateTeamService>["view"]',
    versioning: {kind: 'unversioned', gap: 'Add a contract field before maestro 4 depends on it.'},
    audience: 'Lab readers and active seat holders of the assignment.',
    privacy: ['no future nodes, teammate identities, raw reasons or pending effects'],
    presentation: ['empty choices means "not your turn" or "not active", never an error',
      'this is a fictional simulation, not an employment evaluation'],
  },
  {
    id: 'enterprise.team-contributions',
    producer: 'lib/detroid/enterprise/team-simulation.ts#corporateTeamService.contributions',
    payloadType: 'TeamContribution[]',
    versioning: {kind: 'unversioned', gap: 'Add a contract field before maestro 4 depends on it.'},
    audience: "Laboratory 'read' only (participants never receive it).",
    privacy: ['attributed per user: show only to authorized facilitators', 'no raw reasons'],
    presentation: ['metric deltas describe the fictional company, not the person'],
  },
  {
    id: 'enterprise.evaluation-receipt',
    producer: 'lib/detroid/enterprise/evaluation.ts#corporateEvaluationService',
    payloadType: 'EvaluationReceipt',
    versioning: {kind: 'unversioned', gap: 'Receipt only; stable but untagged.'},
    audience: 'The participant (submit) or the reviewer (review).',
    privacy: ['no competency levels, rankings or certificates'],
    presentation: ["'needs_changes' is formative feedback, not a failing grade"],
  },
  {
    id: 'enterprise.company-library',
    producer: 'lib/detroid/enterprise/company-library.ts#companyLibraryService',
    payloadType: 'CompanyReceipt',
    versioning: {kind: 'unversioned', gap: 'Receipt and resolved SimulatedCompany are untagged.'},
    audience: "Organization-wide laboratory 'edit', 'review' or 'publish'; 'read' to resolve a published snapshot.",
    privacy: ["fictional companies only (dataClassification 'synthetic'); a different person must approve with a privacy review"],
    presentation: ['show the reviewer step as required before use; published versions are read-only (edit = new version)'],
  },
  {
    id: 'enterprise.editorial-receipt',
    producer: 'lib/detroid/enterprise/versioning.ts#editorialService',
    payloadType: 'EditorialReceipt',
    versioning: {kind: 'unversioned', gap: 'Receipt only; stable but untagged.'},
    audience: "Laboratory 'edit', 'review' or 'publish' for the scenario's scope.",
    privacy: ['scenarios are fictional; real personal or company data is rejected upstream'],
    presentation: ['publish requires a different human reviewer; show who must act next, not a generic error'],
  },
]);
