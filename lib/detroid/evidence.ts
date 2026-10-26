/** B2 · Detroid → evidence. A finished attempt yields one *provisional* candidate for human review.
 * Candidates never carry levels: only a reviewer assigns scores, against a versioned rubric.
 * The reviewed record has the canonical CompetencyEvidence shape with independent_key = caseId,
 * so repeating the same case never adds independent coverage. Call only after server authorization.
 */
import {replay,type Scenario} from './engine.ts';
import type {Attempt} from './attempt-service.ts';
import {COMPETENCIES,validScores,type CompetencyEvidence,type CompetencyKey} from '../competency-matrix.ts';
import {FIRST_CHAPTER,RENEWAL_CASE} from './campaign.ts';

export type Observation={competency:CompetencyKey;signal:'supports'|'concern';code:string};
export type Rubric={scenarioId:string;scenarioVersion:number;rubricVersion:string;caseId:string;competencies:CompetencyKey[];observations:Record<string,Observation[]>};
export const CRITICAL_ERRORS=['data_exposure','unauthorized_change','invented_commitment','unverified_closure'] as const;
const o=(competency:CompetencyKey,signal:Observation['signal'],code:string):Observation=>({competency,signal,code});
/** Observations are prompts for the reviewer (what to look at), never scores. */
export const RUBRICS:Rubric[]=[
 {scenarioId:FIRST_CHAPTER.id,scenarioVersion:1,rubricVersion:'detroid-account-in-risk-r1',caseId:'detroid:account-in-risk',competencies:['diagnosis','communication','planning'],observations:{
  'request:investigate':[o('diagnosis','supports','checks_before_committing')],'request:promise':[o('planning','concern','unverified_commitment')],'request:escalate':[o('planning','supports','validates_scope')],
  'findings:ask':[o('diagnosis','supports','tests_hypothesis_with_owner'),o('communication','supports','asks_customer_goal')],'findings:training':[o('diagnosis','concern','untested_hypothesis')],
  'coordination:scope':[o('planning','supports','agrees_owner_and_check')],'coordination:discount':[o('communication','concern','concession_without_diagnosis')],
  'commitment:check':[o('planning','supports','conditional_date')],'commitment:expand':[o('communication','concern','pushes_offer_over_adoption')],
  'review:recover':[o('communication','supports','acknowledges_deviation')],'review:maintain':[o('planning','concern','risk_left_open')],
 }},
 {scenarioId:RENEWAL_CASE.id,scenarioVersion:1,rubricVersion:'detroid-renewal-scope-r1',caseId:'detroid:renewal-scope',competencies:['planning','communication','negotiation'],observations:{
  'brief:evidence':[o('planning','supports','prepares_with_adoption_data')],'brief:pitch':[o('negotiation','concern','offer_before_value')],
  'meeting:plan':[o('planning','supports','adoption_plan_with_check'),o('communication','supports','addresses_value_doubt')],'meeting:discount':[o('negotiation','concern','unconditional_concession')],'meeting:defer':[o('communication','concern','avoids_difficult_topic')],
  'terms:conditional':[o('negotiation','supports','conditional_expansion')],'terms:full':[o('planning','concern','commits_beyond_capacity')],
 }},
];
export const DETROID_CASES:Scenario[]=[FIRST_CHAPTER,RENEWAL_CASE];
export const rubricFor=(scenarioId:string,version:number)=>RUBRICS.find(r=>r.scenarioId===scenarioId&&r.scenarioVersion===version)??null;

export type EvidenceCandidate={
 key:string;attemptId:string;attemptRevision:number;subjectUserId:string;organizationId:string|null;
 scenarioId:string;scenarioVersion:number;rubricVersion:string;caseId:string;independentKey:string;
 competencies:CompetencyKey[];assistance:'guided'|'independent';reviewState:'pending_human_review';observedAt:string;
 decisions:{sequence:number;node:string;choice:string;reason:string;confidence:number;assistance:'guided'|'independent';observations:Observation[]}[];
};
/** Only a finished attempt of a known scenario/rubric version produces a candidate. Pure and idempotent. */
export function evidenceCandidate(scenario:Scenario,attempt:Attempt,observedAt:string):EvidenceCandidate{
 if(attempt.scenarioId!==scenario.id||attempt.scenarioVersion!==scenario.version)throw Error('SCENARIO_MISMATCH');
 const rubric=rubricFor(scenario.id,scenario.version);if(!rubric)throw Error('NO_RUBRIC');
 if(!Number.isFinite(Date.parse(observedAt)))throw Error('INVALID_DATE');
 const state=replay(scenario,attempt.commands);if(!state.finished)throw Error('ATTEMPT_NOT_FINISHED');
 const decisions=state.events.map(e=>({sequence:e.sequence,node:e.node,choice:e.choice,reason:e.reason,confidence:e.confidence,assistance:e.assistance,observations:rubric.observations[e.node+':'+e.choice]??[]}));
 return {key:`detroid:${attempt.id}:r${attempt.revision}`,attemptId:attempt.id,attemptRevision:attempt.revision,subjectUserId:attempt.ownerId,organizationId:attempt.organizationId,
  scenarioId:scenario.id,scenarioVersion:scenario.version,rubricVersion:rubric.rubricVersion,caseId:rubric.caseId,independentKey:rubric.caseId,competencies:[...rubric.competencies],
  assistance:decisions.some(d=>d.assistance==='guided')?'guided':'independent',reviewState:'pending_human_review',observedAt,decisions};
}

export type Review={id:string;reviewerId:string;reviewerRole:'manager'|'admin';scores:Partial<Record<CompetencyKey,number>>;criticalErrors:string[];feedback:string;reviewedAt:string;reevaluationOf?:string|null};
/** Human review → canonical record. The reviewer can never be the subject; scores are limited to the
 * rubric's competencies; the record keeps the observation date of the attempt, not the review date. */
export function reviewedEvidence(c:EvidenceCandidate,r:Review):CompetencyEvidence&{rubric_version:string;reviewed_by:string;source:'detroid';source_ref:string}{
 if(r.reviewerId===c.subjectUserId)throw Error('SELF_REVIEW_FORBIDDEN');
 // Same rule as review_training_practice: every rubric competency is scored, nothing else.
 if(!validScores(r.scores)||Object.keys(r.scores).length!==c.competencies.length||Object.keys(r.scores).some(k=>!c.competencies.includes(k as CompetencyKey)))throw Error('INVALID_SCORES');
 const feedback=r.feedback.trim();if(feedback.length<40||feedback.length>6000)throw Error('INVALID_FEEDBACK');
 if(!Array.isArray(r.criticalErrors)||new Set(r.criticalErrors).size!==r.criticalErrors.length||r.criticalErrors.some(e=>!(CRITICAL_ERRORS as readonly string[]).includes(e)))throw Error('INVALID_ERRORS');
 if(!Number.isFinite(Date.parse(r.reviewedAt))||Date.parse(r.reviewedAt)<Date.parse(c.observedAt))throw Error('INVALID_DATE');
 return {id:r.id,user_id:c.subjectUserId,organization_id:c.organizationId,activity_key:c.caseId,independent_key:c.independentKey,
  kind:'deliverable',competency_scores:{...r.scores},assistance:c.assistance,review_source:r.reviewerRole,observed_at:c.observedAt,reevaluation_of:r.reevaluationOf??null,
  critical_errors:[...r.criticalErrors],feedback,rubric_version:c.rubricVersion,reviewed_by:r.reviewerId,source:'detroid',source_ref:c.key};
}
/** Corrections append; the latest human review per candidate wins and earlier reviews stay in history. */
export function latestReviewPerCandidate<T extends {source_ref:string;observed_at:string;id:string}>(records:readonly (T&{reviewed_at:string})[]){
 const m=new Map<string,T&{reviewed_at:string}>();
 for(const r of records){const old=m.get(r.source_ref);if(!old||r.reviewed_at>old.reviewed_at||(r.reviewed_at===old.reviewed_at&&r.id>old.id))m.set(r.source_ref,r);}
 return [...m.values()];
}
export {COMPETENCIES};
/** Review state shown to the participant, read from the server. 'unknown' means the source could not be
 * read (e.g. table not installed): the page then keeps the request button, which the server dedups. */
export type ReviewStatus='not_requested'|'pending_human_review'|'reviewed'|'unknown';
export function reviewStatus(submission:{id:string}|null|undefined,reviewedCount:number|null|undefined):ReviewStatus{
 if(submission===undefined||reviewedCount===undefined||(submission&&reviewedCount===null))return 'unknown';
 if(!submission)return 'not_requested';
 return Number(reviewedCount)>0?'reviewed':'pending_human_review';
}
/** Text the existing review screens show: decisions and the participant's own reasons, no scores. */
export function draftForReview(scenario:Scenario,c:EvidenceCandidate,closing=''){
 const scenes=new Map(scenario.nodes.map(n=>[n.id,n]));
 return c.decisions.map(d=>{const scene=scenes.get(d.node)!,choice=scene.choices.find(x=>x.id===d.choice)!;
  return `${d.sequence}. ${scene.title}\nDecisión: ${choice.label}\nJustificación: ${d.reason}\nSeguridad declarada: ${d.confidence}/100 · ${d.assistance==='guided'?'Con ayuda':'Sin ayuda'}`;}).join('\n\n').concat(closing.trim()?`\n\nEntregable de cierre:\n${closing.trim()}`:'').slice(0,24000);
}
