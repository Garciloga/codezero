import {COMPETENCIES,summarizeCompetency,type CompetencyEvidence,type CompetencyKey,type JobProfile} from './competency-matrix.ts';
import {competencyViewsAsOf,type EvidenceScope,type canonicalCompetencyView} from './detroid/competency-view.ts';
import type {proposeDecisionEvidence} from './detroid/evidence-candidates.ts';

/** Status describes evidence, never treats course completion as demonstrated skill. */
export function passportStatus(level:number,count:number){
  if(Number.isInteger(level)&&level>=3&&level<=4&&Number.isInteger(count)&&count>=3)return {key:'demonstrated',label:'Demostrada'} as const;
  if(Number.isInteger(count)&&count>0)return {key:'practiced',label:'En práctica'} as const;
  return {key:'developing',label:'Por desarrollar'} as const;
}

/** G6 · Stage of one source record. Practice and provisional records are history,
 * not validation; only the canonical rule turns reviewed evidence into a level. */
export type EvidenceStage = 'practice'|'provisional'|'reviewed';
export function evidenceStage(e: CompetencyEvidence): EvidenceStage {
  if ((e.review_source === 'manager' || e.review_source === 'admin') && !e.critical_errors.length) return 'reviewed';
  return e.review_source === 'self' ? 'provisional' : 'practice';
}

const KEYS = Object.keys(COMPETENCIES) as CompetencyKey[];
/** Authorized evidence history with traceable provenance. Input MUST already be the
 * scoped snapshot of trainingPerson (same user + context). `superseded` marks a record
 * the canonical rule replaced (later human review / correction of the same case). */
export function passportTimeline(evidence: CompetencyEvidence[], now = new Date(), key: CompetencyKey|null = null) {
  const retained = new Set(KEYS.flatMap(k => summarizeCompetency(evidence, k, now).evidence.map(e => e.id)));
  return evidence
    .filter(e => Date.parse(e.observed_at) <= now.getTime() && (!key || Number.isInteger(e.competency_scores[key])))
    .map(e => ({
      id: e.id, activityKey: e.activity_key, observedAt: e.observed_at, kind: e.kind, assistance: e.assistance,
      reviewSource: e.review_source, stage: evidenceStage(e), caseKey: e.independent_key,
      competencies: (Object.keys(e.competency_scores) as CompetencyKey[]).filter(k => Object.hasOwn(COMPETENCIES, k)).sort(),
      superseded: !retained.has(e.id), reevaluationOf: e.reevaluation_of ?? null, criticalErrors: e.critical_errors.length,
    }))
    .sort((a, b) => b.observedAt.localeCompare(a.observedAt) || a.id.localeCompare(b.id));
}

/** Evolution of validated levels at monthly checkpoints (same scope, profile, rule). */
export function passportEvolution(evidence: CompetencyEvidence[], scope: EvidenceScope, profile: JobProfile|null, now = new Date(), months = 6) {
  const dates = Array.from({length: Math.max(1, Math.min(12, months))}, (_, i) => new Date(now.getTime() - i * 30 * 86400000));
  const views = competencyViewsAsOf(evidence, scope, profile, dates);
  return KEYS.map(k => ({key: k, points: views.map(v => ({at: v.readAt, level: v.competencies.find(c => c.key === k)!.validatedLevel,
    cases: v.competencies.find(c => c.key === k)!.independentCaseCount}))}));
}

/** Claim shown on the passport. Never a diploma or certificate. */
export type PassportClaim = 'validated'|'pending_review'|'in_practice'|'no_data';
export function passportClaim(row: ReturnType<typeof canonicalCompetencyView>['competencies'][number]): PassportClaim {
  if (row.validatedLevel !== null) return 'validated';
  if (row.reviewState === 'pending_review') return 'pending_review';
  return row.reviewState === 'no_data' ? 'no_data' : 'in_practice';
}

/** Reviewed cases and deliverables (one per independent case), most recent first. */
export function passportCases(evidence: CompetencyEvidence[]) {
  const reviewed = evidence.filter(e => evidenceStage(e) === 'reviewed' && e.kind !== 'exercise')
    .sort((a, b) => b.observed_at.localeCompare(a.observed_at) || a.id.localeCompare(b.id));
  const seen = new Set<string>();
  return reviewed.filter(e => !seen.has(e.independent_key) && Boolean(seen.add(e.independent_key)))
    .map(e => ({id: e.id, activityKey: e.activity_key, kind: e.kind, observedAt: e.observed_at, caseKey: e.independent_key,
      competencies: (Object.keys(e.competency_scores) as CompetencyKey[]).filter(k => Object.hasOwn(COMPETENCIES, k)).sort()}));
}

/** Detroid experiences: practice with provenance, pending human review. Repeats of
 * the same case family are one experience; nothing here grants a level. */
export function passportDetroidExperiences(proposals: ReturnType<typeof proposeDecisionEvidence>[]) {
  const byFamily = new Map<string, {independentKey: string; attempts: Set<string>; competencies: Set<CompetencyKey>; criteria: Set<string>; scenario: string}>();
  for (const p of proposals) for (const c of p.candidates) {
    const row = byFamily.get(c.independentKey) ?? {independentKey: c.independentKey, attempts: new Set(), competencies: new Set(), criteria: new Set(), scenario: `${c.scenarioId}@${c.scenarioVersion}`};
    row.attempts.add(c.attemptId); row.competencies.add(c.competencyKey); row.criteria.add(c.criterionKey); byFamily.set(c.independentKey, row);
  }
  return [...byFamily.values()].map(r => ({independentKey: r.independentKey, scenario: r.scenario, attempts: r.attempts.size,
    competencies: [...r.competencies].sort(), criteria: [...r.criteria].sort(),
    stage: 'practice_pending_review' as const, grantsValidatedCompetency: false as const, grantsCertificate: false as const}));
}
