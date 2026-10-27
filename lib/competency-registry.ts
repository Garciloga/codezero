import {COMPETENCIES,COMPETENCY_DEFINITIONS_VERSION,LEVEL_SEMANTICS,isCompetencyKey,type CompetencyKey,type EvidenceKind,type JobProfile} from './competency-matrix.ts';
import {ROLE_TRAINING_VERSION,TRAINING_ACTIVITIES,type TrainingActivity} from './role-training-content.ts';
import {PROFESSIONAL_ACTIVITIES} from './professional-route-content.ts';
import {WEEKLY_CASES} from './weekly-cases.ts';
import {ROLE_SKILLS,ROLE_SKILLS_VERSION} from './role-skills.ts';
import {CAREER_DIMENSIONS,type CareerDimension} from './career-guidance.ts';
import {detroidNodeProvenance} from './detroid/evidence-mapping.ts';
import {ACADEMY_LINKS_PROPOSAL_VERSION,approvedAcademyLinks} from './academy-competency-links.ts';
import type {canonicalCompetencyView} from './detroid/competency-view.ts';

/** G3 · Universal competency map. A read-only registry OVER the canonical matrix:
 * no second skill matrix, no new keys and no level calculation. It records which
 * existing source observes which canonical competency, under which version, and
 * whether that source can ever feed a validated level (after the existing rules). */
export const COMPETENCY_REGISTRY_VERSION = 'competency-registry-v1' as const;
const KEYS = Object.keys(COMPETENCIES) as CompetencyKey[];

export type CompetencySourceType = 'role_training'|'professional_route'|'weekly_case'|'role_skill_drill'|'detroid_node'|'academy_course';
export type ActivityCompetencyLink = {
  sourceType: CompetencySourceType; sourceKey: string; sourceVersion: string;
  competencies: CompetencyKey[]; evidenceKind: EvidenceKind|'decision_observation'|'practice_only';
  rubricVersion: string|null; criterionKey: string|null;
  /** True only when the source writes learning_evidence_history under the canonical rules. */
  feedsCanonicalHistory: boolean;
};

const trainingLink = (sourceType: 'role_training'|'professional_route'|'weekly_case') => (a: TrainingActivity): ActivityCompetencyLink => ({
  sourceType, sourceKey: a.key, sourceVersion: ROLE_TRAINING_VERSION, competencies: [...a.competencies],
  evidenceKind: a.kind, rubricVersion: null, criterionKey: null, feedsCanonicalHistory: true,
});

export function activityCompetencyLinks(): ActivityCompetencyLink[] {
  return [
    ...TRAINING_ACTIVITIES.map(trainingLink('role_training')),
    ...PROFESSIONAL_ACTIVITIES.map(trainingLink('professional_route')),
    ...WEEKLY_CASES.map(trainingLink('weekly_case')),
    // Lote 5 drills are graded practice and are explicitly never official evidence.
    ...ROLE_SKILLS.map(s => ({sourceType: 'role_skill_drill' as const, sourceKey: s.lab.key, sourceVersion: ROLE_SKILLS_VERSION,
      competencies: [...s.competencies], evidenceKind: 'practice_only' as const, rubricVersion: null, criterionKey: null, feedsCanonicalHistory: false})),
    // Detroid decisions are provisional observations pending human review (B1/B2).
    ...detroidNodeProvenance().map(n => ({sourceType: 'detroid_node' as const, sourceKey: n.nodeRef, sourceVersion: String(n.scenarioVersion),
      competencies: [...n.competencies], evidenceKind: 'decision_observation' as const, rubricVersion: n.rubricVersion,
      criterionKey: n.criterionKey, feedsCanonicalHistory: false})),
    // Academy courses: only owner-approved editorial links; history wiring is pending (F2).
    ...approvedAcademyLinks().map(l => ({sourceType: 'academy_course' as const, sourceKey: l.course, sourceVersion: ACADEMY_LINKS_PROPOSAL_VERSION,
      competencies: [...l.primary], evidenceKind: 'practice_only' as const, rubricVersion: null, criterionKey: null, feedsCanonicalHistory: false})),
  ];
}

export function validateCompetencyLinks(links: readonly ActivityCompetencyLink[]) {
  const seen = new Set<string>();
  for (const link of links) {
    const id = link.sourceType + ':' + link.sourceKey;
    if (seen.has(id)) throw Error('DUPLICATE_COMPETENCY_LINK:' + id);
    seen.add(id);
    if (!link.sourceKey || !link.sourceVersion || !link.competencies.length
      || new Set(link.competencies).size !== link.competencies.length
      || link.competencies.some(k => !isCompetencyKey(k))) throw Error('INVALID_COMPETENCY_LINK:' + id);
    if (link.feedsCanonicalHistory && (link.evidenceKind === 'practice_only' || link.evidenceKind === 'decision_observation'))
      throw Error('PRACTICE_CANNOT_FEED_HISTORY:' + id);
  }
  return links;
}

/** Per competency: how many sources of each type observe it. Coverage of the catalog, not of a person. */
export function competencyCorrespondences(links: readonly ActivityCompetencyLink[] = validateCompetencyLinks(activityCompetencyLinks())) {
  return KEYS.map(key => {
    const sources = links.filter(l => l.competencies.includes(key));
    const bySource = Object.fromEntries((['role_training','professional_route','weekly_case','role_skill_drill','detroid_node','academy_course'] as const)
      .map(type => [type, sources.filter(s => s.sourceType === type).length])) as Record<CompetencySourceType, number>;
    return {key, name: COMPETENCIES[key], bySource,
      canonicalSources: sources.filter(s => s.feedsCanonicalHistory).length,
      practiceOnlySources: sources.filter(s => !s.feedsCanonicalHistory).length};
  });
}

/** Exploratory career dimensions are preferences/affinities, never validated levels.
 * The relation is editorial and only helps navigation ("you may also want to practice"). */
export type CareerDimensionRelation = {dimension: CareerDimension; relation: 'related_preference'|'no_equivalent'; competencies: CompetencyKey[]; grantsLevel: false};
const DIMENSION_LINKS: Record<CareerDimension, CompetencyKey[]> = {
  technical_problem_solving: ['technical','diagnosis'], customer_orientation: ['communication'], commercial_persuasion: ['negotiation'],
  organization_execution: ['planning','prioritization'], analysis_precision: ['data'], explanatory_communication: ['communication'],
  ambiguity_tolerance: [], leadership_coordination: ['collaboration'], autonomy: [], relational_preference: [],
  troubleshooting: ['diagnosis','technical'], documentation: ['documentation'], negotiation: ['negotiation'],
  stakeholder_management: ['communication','collaboration'], project_management: ['planning'], anticipation_service: [],
  resilience_rejection: [], teaching_adoption: ['communication'], software_building: ['technical'], escalation_depth: ['diagnosis'],
  proactive_value: [], prospecting: [], closing: ['negotiation'], strategic_accounts: ['planning','negotiation'],
  executive_support: ['prioritization','documentation'], people_management: ['collaboration'],
};
export const CAREER_DIMENSION_RELATIONS: readonly CareerDimensionRelation[] = CAREER_DIMENSIONS.map(dimension => ({
  dimension, relation: DIMENSION_LINKS[dimension].length ? 'related_preference' : 'no_equivalent',
  competencies: [...DIMENSION_LINKS[dimension]], grantsLevel: false,
}));

export function positionCompetencies(profile: JobProfile) {
  return KEYS.map(key => ({key, name: COMPETENCIES[key], weight: profile.weights[key], expected: profile.expected[key]}));
}

type CanonicalView = ReturnType<typeof canonicalCompetencyView>;
export type TransferState = 'no_validated_evidence'|'validated_meets_target'|'validated_below_target';
/** Relationship between two published job profiles. Shared high-weight competencies
 * are transferable focus areas; the person's state comes only from the canonical view. */
export function transferableCompetencies(from: JobProfile, to: JobProfile, view: CanonicalView|null = null) {
  if (from.position_key === to.position_key) throw Error('SAME_POSITION');
  return KEYS.filter(key => to.weights[key] === 'high' || from.weights[key] === 'high').map(key => {
    const validated = view?.competencies.find(c => c.key === key)?.validatedLevel ?? null;
    const state: TransferState = validated === null ? 'no_validated_evidence' : validated >= to.expected[key] ? 'validated_meets_target' : 'validated_below_target';
    return {key, name: COMPETENCIES[key], sharedFocus: from.weights[key] === 'high' && to.weights[key] === 'high',
      fromExpected: from.expected[key], toExpected: to.expected[key], validatedLevel: validated, state};
  }).sort((a, b) => Number(b.sharedFocus) - Number(a.sharedFocus) || KEYS.indexOf(a.key) - KEYS.indexOf(b.key));
}

export const COMPETENCY_REGISTRY = {
  version: COMPETENCY_REGISTRY_VERSION, definitionsVersion: COMPETENCY_DEFINITIONS_VERSION,
  definitions: KEYS.map(key => ({key, name: COMPETENCIES[key]})), levels: LEVEL_SEMANTICS,
} as const;

/** G6 · Positions that share high-weight focus with the current one, for the passport.
 * Navigation aid only: no fit score, no eligibility and no ranking of people. */
export function relatedPositions(current: JobProfile|null, profiles: JobProfile[], view: CanonicalView|null, limit = 3) {
  if (!current) return [];
  const latest = new Map<string, JobProfile>();
  for (const p of profiles) if (p.position_key !== current.position_key && (!latest.has(p.position_key) || latest.get(p.position_key)!.version < p.version)) latest.set(p.position_key, p);
  return [...latest.values()].map(to => ({positionKey: to.position_key, profileVersion: to.version, competencies: transferableCompetencies(current, to, view).filter(r => r.sharedFocus)}))
    .filter(r => r.competencies.length >= 2)
    .sort((a, b) => b.competencies.length - a.competencies.length || a.positionKey.localeCompare(b.positionKey)).slice(0, Math.max(0, limit));
}
