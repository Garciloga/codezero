import {COMPETENCIES,DEFAULT_JOB_PROFILES,type CompetencyKey,type JobProfile} from './competency-matrix.ts';
import {validateEvidenceMapping,type EvidenceMapping} from './detroid/evidence-candidates.ts';
import {FIRST_CHAPTER_EVIDENCE_MAPPING} from './detroid/evidence-mapping.ts';
import type {Scenario} from './detroid/engine.ts';
import type {canonicalCompetencyView} from './detroid/competency-view.ts';

/** G17 · Intelligence layer of the corporate lab: templates, rubric/competency links,
 * human-review criteria, assignment PROPOSALS, differentiated evaluation and coaching.
 * Narrative engine (F1), API/persistence (F2) and Detroid UI (F3) are out of scope:
 * this module is pure, writes nothing and never assigns or evaluates on its own. */
export const CORPORATE_LAB_VERSION = 'corporate-lab-intelligence-v1' as const;
type View = ReturnType<typeof canonicalCompetencyView>;
export type ReviewCriterion = {criterionKey: string; description: string; reviewerRole: 'manager'|'admin'; requiresHumanReview: true};
export type LabCaseTemplate = {
  templateKey: string; version: number; positionKeys: string[];
  mapping: EvidenceMapping; reviewCriteria: ReviewCriterion[];
};

export function validateLabTemplate(template: LabCaseTemplate, scenario: Scenario) {
  validateEvidenceMapping(scenario, template.mapping);
  const known = new Set(DEFAULT_JOB_PROFILES.map(p => p.position_key));
  if (!/^[a-z0-9-]{3,80}$/.test(template.templateKey) || !Number.isInteger(template.version) || template.version < 1) throw Error('INVALID_LAB_TEMPLATE');
  if (!template.positionKeys.length || template.positionKeys.some(p => !known.has(p))) throw Error('UNKNOWN_POSITION');
  const criteria = new Set(template.mapping.links.map(l => l.criterionKey));
  const reviewed = new Set(template.reviewCriteria.map(c => c.criterionKey));
  // Every observed criterion needs an explicit human review criterion, and nothing more.
  if (criteria.size !== reviewed.size || [...criteria].some(c => !reviewed.has(c)) || template.reviewCriteria.length !== reviewed.size
    || template.reviewCriteria.some(c => c.requiresHumanReview !== true || !c.description.trim() || c.description.length > 400)) throw Error('INCOMPLETE_REVIEW_CRITERIA');
  return {templateKey: template.templateKey, version: template.version, competencies: templateCompetencies(template)};
}
export const templateCompetencies = (t: LabCaseTemplate) =>
  [...new Set(t.mapping.links.flatMap(l => l.competencies))].sort((a, b) => Object.keys(COMPETENCIES).indexOf(a) - Object.keys(COMPETENCIES).indexOf(b));

/** Templates relevant for a job profile, by overlap with its high-weight competencies. */
export function templatesForPosition(templates: LabCaseTemplate[], profile: JobProfile) {
  return templates.filter(t => t.positionKeys.includes(profile.position_key))
    .map(t => ({template: t, focus: templateCompetencies(t).filter(k => profile.weights[k] === 'high')}))
    .sort((a, b) => b.focus.length - a.focus.length || a.template.templateKey.localeCompare(b.template.templateKey));
}

export type LabCandidate = {userId: string; active: boolean; view: View; caseFamilies: {caseFamilyKey: string; reviewed: boolean}[]};
/** Assignment PROPOSALS for a leader to accept or discard. Order is by user id (neutral),
 * never by score. Repeating a case family already reviewed adds no independent evidence. */
export function proposeLabAssignments(template: LabCaseTemplate, candidates: LabCandidate[], organizationId: string) {
  const competencies = templateCompetencies(template);
  const proposals = [], skipped: {userId: string; reason: 'inactive'|'other_context'|'repeat_no_new_evidence'|'awaiting_review'|'no_training_need'}[] = [];
  for (const c of [...candidates].sort((a, b) => a.userId.localeCompare(b.userId))) {
    if (!c.active) { skipped.push({userId: c.userId, reason: 'inactive'}); continue; }
    if (c.view.context.kind !== 'organization' || c.view.context.id !== organizationId) { skipped.push({userId: c.userId, reason: 'other_context'}); continue; }
    const family = c.caseFamilies.filter(f => f.caseFamilyKey === template.mapping.caseFamilyKey);
    if (family.some(f => f.reviewed)) { skipped.push({userId: c.userId, reason: 'repeat_no_new_evidence'}); continue; }
    if (family.length) { skipped.push({userId: c.userId, reason: 'awaiting_review'}); continue; }
    const needs = competencies.filter(k => {
      const row = c.view.competencies.find(r => r.key === k)!;
      return row.requiredLevel !== null && (row.validatedLevel === null || row.validatedLevel < row.requiredLevel);
    });
    if (!needs.length) { skipped.push({userId: c.userId, reason: 'no_training_need'}); continue; }
    proposals.push({userId: c.userId, templateKey: template.templateKey, templateVersion: template.version, competencies: needs,
      state: 'proposed' as const, requiresLeaderApproval: true as const, isAssignment: false as const});
  }
  return {version: CORPORATE_LAB_VERSION, proposals, skipped};
}

/** Differentiated evaluation: one human review slot per participant and criterion;
 * the shared team outcome is recorded separately and never attributed equally. */
export function participantEvaluationPlan(template: LabCaseTemplate, participantIds: string[]) {
  const ids = [...new Set(participantIds)].sort();
  if (!ids.length) throw Error('NO_PARTICIPANTS');
  return {
    individual: ids.flatMap(userId => template.reviewCriteria.map(c => ({userId, criterionKey: c.criterionKey, reviewerRole: c.reviewerRole,
      competencies: template.mapping.links.find(l => l.criterionKey === c.criterionKey)!.competencies, state: 'awaiting_human_review' as const}))),
    sharedOutcome: {participants: ids.length, attributableToIndividuals: false as const, grantsLevel: false as const},
  };
}

export type CoachingSuggestion = 'complete_pending_review'|'guided_practice_with_mentor'|'reattempt_with_distinct_case'|'sustain_with_reevaluation';
/** Coaching suggestions for a person's own authorized view; suggestions, not decisions. */
export function coachingSuggestions(template: LabCaseTemplate, view: View) {
  return templateCompetencies(template).map(key => {
    const row = view.competencies.find(r => r.key === key)!;
    const suggestion: CoachingSuggestion = row.reviewState === 'pending_review' ? 'complete_pending_review'
      : row.validatedLevel === null ? 'guided_practice_with_mentor'
      : row.requiredLevel !== null && row.validatedLevel < row.requiredLevel ? 'reattempt_with_distinct_case' : 'sustain_with_reevaluation';
    return {key, suggestion, evidenceRefs: [...row.sourceRefs]};
  });
}

/** Approved template catalog. Descriptions are localized via labCriterionCopy(criterionKey). Only cases with an approved editorial mapping enter;
 * criteria texts describe what a human reviewer examines, never a correct answer. */
export const LAB_CASE_TEMPLATES: readonly LabCaseTemplate[] = [{
  templateKey: 'cs-am-renewal-adoption', version: 1,
  positionKeys: ['customer_success', 'account_manager', 'key_account_manager', 'onboarding'],
  mapping: FIRST_CHAPTER_EVIDENCE_MAPPING,
  reviewCriteria: [
    {criterionKey: 'investigate-before-commitment', description: 'lab-criterion', reviewerRole: 'manager', requiresHumanReview: true},
    {criterionKey: 'contrast-adoption-hypothesis', description: 'lab-criterion', reviewerRole: 'manager', requiresHumanReview: true},
    {criterionKey: 'coordinate-scope-and-capacity', description: 'lab-criterion', reviewerRole: 'manager', requiresHumanReview: true},
    {criterionKey: 'justify-renewal-commitment', description: 'lab-criterion', reviewerRole: 'manager', requiresHumanReview: true},
    {criterionKey: 'review-impact-and-recovery', description: 'lab-criterion', reviewerRole: 'manager', requiresHumanReview: true},
  ],
}];
