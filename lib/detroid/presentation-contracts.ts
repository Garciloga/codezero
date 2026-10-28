import {COMPETENCY_CATALOG_PORT_CONTRACT} from './competency-catalog-port.ts';
import {COMPETENCY_CONTRACT_VERSION} from './competency-view.ts';

/**
 * Index of professional-intelligence outputs that maestro 4 may render. This front ships no UI.
 * Producers keep their own shapes; this index documents them, and
 * tests/detroid-presentation-contracts.test.mjs fails if an entry drifts from the code.
 * Everything here is formative context about a person's own learning: never hiring,
 * performance or certification evidence.
 */
export type CompetencyContractVersioning =
  | {kind: 'contract_version'; field: 'contractVersion'; value: number; discriminator?: string}
  | {kind: 'contract_field'; field: 'contract'; value: string}
  | {kind: 'unversioned'; gap: string};
export type CompetencyPresentationContract = {
  id: string;
  producer: string;
  payloadType: string;
  versioning: CompetencyContractVersioning;
  audience: string;
  privacy: readonly string[];
  presentation: readonly string[];
};

export const COMPETENCY_PRESENTATION_CONTRACTS: readonly CompetencyPresentationContract[] = Object.freeze([
  {id: 'competencies.canonical-view', producer: 'lib/detroid/competency-view.ts#canonicalCompetencyView', payloadType: 'ReturnType<typeof canonicalCompetencyView>',
    versioning: {kind: 'contract_version', field: 'contractVersion', value: COMPETENCY_CONTRACT_VERSION},
    audience: 'The person, or an organization viewer within its own scope.',
    privacy: ['one canonical matrix; no second matrix or engine'],
    presentation: ['level 0 means "sin evidencia suficiente", not "incapaz"']},
  {id: 'competencies.coverage', producer: 'lib/detroid/competency-coverage.ts#diagnoseCompetencyCoverage', payloadType: 'ReturnType<typeof diagnoseCompetencyCoverage>',
    versioning: {kind: 'contract_version', field: 'contractVersion', value: 1},
    audience: 'The person (own context).',
    privacy: ['coverage describes evidence available, not ability'],
    presentation: ['missing evidence and insufficient evidence are different states; never merge them']},
  {id: 'competencies.passport', producer: 'lib/detroid/passport-projection.ts#projectDetroidPassport', payloadType: 'PrivateDetroidPassportProjection',
    versioning: {kind: 'contract_version', field: 'contractVersion', value: 1},
    audience: "Owner only (visibility 'owner_private').",
    privacy: ['every entry carries verifiable provenance; candidate signals are never shown as verified'],
    presentation: ['show provenance (source, review) next to each competency; never a score badge']},
  {id: 'competencies.twin', producer: 'lib/detroid/competency-twin.ts#simulateCompetencyDevelopment', payloadType: 'PrivateCompetencyTwin',
    versioning: {kind: 'contract_version', field: 'contractVersion', value: 1, discriminator: 'competency_development_what_if'},
    audience: 'The person (own context).',
    privacy: ['hypothetical; not a prediction of performance'],
    presentation: ['label as "¿Qué pasaría si…?"; a route with zero activities shows zero opportunities, not inability']},
  {id: 'competencies.cohort-twin', producer: 'lib/detroid/competency-twin-cohort.ts#simulateCohortLearningCapacity', payloadType: 'PrivateCohortTwin',
    versioning: {kind: 'contract_version', field: 'contractVersion', value: 1, discriminator: 'cohort_learning_capacity_what_if'},
    audience: 'Authorized organization viewer.',
    privacy: ['learning capacity of a cohort, never individual ranking'],
    presentation: ['hypothetical capacity only; no names']},
  {id: 'competencies.position-routes', producer: 'lib/detroid/position-routes.ts#projectPositionRoutes', payloadType: 'PositionRoutesProjection',
    versioning: {kind: 'contract_version', field: 'contractVersion', value: 1, discriminator: 'position_route_what_if'},
    audience: 'The person (own context), comparing their current position with up to 4 published positions.',
    privacy: ['hypothetical; never ranks people, predicts hiring or grants a title'],
    presentation: ["'no_evidence' and 'insufficient_evidence' are invitations to practise, not gaps in ability",
      'ladder stage is an educational milestone from career-ladder.ts, not a job title']},
  {id: 'competencies.evolution', producer: 'lib/detroid/competency-evolution.ts#competencyEvolution', payloadType: 'CompetencyEvolution',
    versioning: {kind: 'contract_version', field: 'contractVersion', value: 1, discriminator: 'competency_level_evolution'},
    audience: "Owner only (visibility 'owner_private').",
    privacy: ['one person, one context; foreign records abort the projection', 'descriptive: no forecast, ranking or causal claim'],
    presentation: ["a 'down' change shows the evidence that explains it (e.g. a critical error), never a judgement",
      "'no_evidence' series render as an empty state, not as level 0 on a chart"]},
  {id: 'competencies.development-plan-draft', producer: 'lib/detroid/development-plan-draft.ts#draftDevelopmentGoals', payloadType: 'DevelopmentPlanDraft',
    versioning: {kind: 'contract_version', field: 'contractVersion', value: 1, discriminator: 'development_plan_draft'},
    audience: 'The manager preparing a proposal in the existing development-plan form.',
    privacy: ['pre-fill only: nothing is stored until the manager proposes and the person accepts'],
    presentation: ['show as editable suggestions inside the existing form, never as an already agreed plan']},
  {id: 'competencies.adaptive-plan', producer: 'lib/detroid/adaptive-academy.ts#selectAdaptiveAcademyNext', payloadType: 'AdaptiveAcademyPlan',
    versioning: {kind: 'contract_version', field: 'contractVersion', value: 1},
    audience: 'The person (own context).',
    privacy: ['suggestions only: requiresUserAction, never assigns, enrolls or awards'],
    presentation: ['withdrawn or unauthorized activities never appear as startable steps']},
  {id: 'competencies.catalog-port', producer: 'lib/detroid/competency-catalog-port.ts#createCompetencyCatalogPort', payloadType: 'ResolvedActivityCompetencies',
    versioning: {kind: 'contract_field', field: 'contract', value: COMPETENCY_CATALOG_PORT_CONTRACT},
    audience: 'Server-side consumers (team recommendations v2).',
    privacy: ["kind 'formative_context', isEvidence false"],
    presentation: ['competencies shown next to a team suggestion are context, never evidence']},
  {id: 'competencies.learning-recommendations', producer: 'lib/detroid/learning-recommendations.ts#recommendLearningActivities', payloadType: 'LearningRecommendation[]',
    versioning: {kind: 'unversioned', gap: 'Array output without a contract tag; wrap before maestro 4 depends on it.'},
    audience: 'The person (own context).',
    privacy: ['suggestions only; no assignment or enrolment'],
    presentation: ["reason 'explore_without_evidence' is an invitation, not a deficit"]},
  {id: 'competencies.decision-signals', producer: 'lib/detroid/decision-signals.ts#decisionSignals', payloadType: 'DecisionSignal',
    versioning: {kind: 'unversioned', gap: 'Untagged; candidate signals.'},
    audience: 'The person (own context).',
    privacy: ['candidate signals require human review before any verified use'],
    presentation: ["label as 'señal candidata', never as competence"]},
  {id: 'competencies.reviewed-links', producer: 'lib/detroid/reviewed-competency-links.ts#reviewedCompetencyLinks', payloadType: 'ReviewedCompetencyLink',
    versioning: {kind: 'unversioned', gap: 'Untagged.'},
    audience: 'The person (own context).',
    privacy: ['links exist only after human review'],
    presentation: ['show the reviewer decision and date as provenance']},
]);
