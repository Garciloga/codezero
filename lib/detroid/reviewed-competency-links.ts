import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';
import type {DecisionSignal,DecisionSignalScope} from './decision-signals.ts';

/** Authorized academic review snapshot; never accept direct client-supplied reviews. */
export type DecisionHumanReview={
 candidateKey:string;subjectUserId:string;organizationId:string|null;
 scenarioId:string;scenarioVersion:number;rubricVersion:string;
 reviewId:string;revision:number;reviewerId:string;reviewerRole:'manager'|'admin';
 reviewedAt:string;disposition:'accepted_for_consideration'|'rejected';
 autonomyObserved:'recognition'|'guided'|'independent'|null;
};
export type ReviewedCompetencyLink={
 candidateKey:string;competencyKey:CompetencyKey;criterionKey:string;
 subjectUserId:string;organizationId:string|null;independentKey:string;
 scenarioId:string;scenarioVersion:number;rubricVersion:string;
 attemptId:string;sourceEventId:string;nodeId:string;
 reviewState:'pending_review'|'rejected'|'reviewed_for_consideration';
 reviewId:string|null;reviewRevision:number|null;reviewedAt:string|null;
 autonomyObserved:DecisionHumanReview['autonomyObserved'];
 contributesToCanonicalLevel:false;
 provenance:{sourceType:'detroid_committed_decision';sourceKey:string;simulated:true};
};
const sameScope=(userId:string,organizationId:string|null,scope:DecisionSignalScope)=>
 userId===scope.userId&&organizationId===scope.organizationId;
// Date.parse truncates microseconds; normalize to six digits before comparison.
const preciseTime=(value:string)=>value.replace(/(?:\.(\d{1,6}))?Z$/,
 (_full, fraction:string|undefined)=>`.${(fraction??'').padEnd(6,'0')}Z`);
const validDate=(value:string,now:Date)=>typeof value==='string'
 &&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value)
 &&!value.startsWith('0000')&&Number.isFinite(Date.parse(value))
 &&new Date(value).toISOString().slice(0,19)===value.slice(0,19)
 &&preciseTime(value)<=preciseTime(now.toISOString());

/** Latest human correction wins. Reviewed-for-consideration is NOT a score:
 * only the existing academic pipeline may persist valid CompetencyEvidence. */
export function reviewedCompetencyLinks(
 signals:readonly DecisionSignal[],reviews:readonly DecisionHumanReview[],scope:DecisionSignalScope,now=new Date(),
):ReviewedCompetencyLink[]{
 if(scope?.canRead!==true||!scope.userId?.trim()||(scope.organizationId!==null&&!scope.organizationId?.trim())
  ||!Number.isFinite(now.getTime()))throw Error('FORBIDDEN');
 if(!Array.isArray(signals)||!Array.isArray(reviews))
  throw Error('INVALID_REVIEW_SNAPSHOT');
 const signalsByKey=new Map<string,DecisionSignal>();
 for(const signal of signals){
  if(!signal||signal.subjectUserId!==scope.userId||
   signal.organizationId!==scope.organizationId)throw Error('FORBIDDEN');
  if(!signal.candidateKey?.trim()||!signal.independentKey?.trim()||
   !signal.attemptId?.trim()||!signal.sourceEventId?.trim()||
   !signal.scenarioId?.trim()||!signal.nodeId?.trim()||
   !signal.criterionKey?.trim()||!signal.rubricVersion?.trim()||
   !Number.isSafeInteger(signal.scenarioVersion)||signal.scenarioVersion<1||
   signalsByKey.has(signal.candidateKey)||!Object.hasOwn(COMPETENCIES,signal.competencyKey)||
   signal.provenance?.sourceType!=='detroid_committed_decision'||
   signal.provenance.simulated!==true||
   signal.provenance.sourceKey!==signal.candidateKey)
   throw Error('INVALID_DECISION_SIGNALS');
  signalsByKey.set(signal.candidateKey,signal);
 }
 // Validate every historical revision, not just the currently highest one.
 const revisions=new Map<string,Map<number,DecisionHumanReview>>();
 for(const review of reviews){
  if(!sameScope(review.subjectUserId,review.organizationId,scope))throw Error('FORBIDDEN');
  const signal=signalsByKey.get(review.candidateKey);
  if(!signal)throw Error('UNKNOWN_REVIEW_SOURCE');
  if(review.scenarioId!==signal.scenarioId||review.scenarioVersion!==signal.scenarioVersion
   ||review.rubricVersion!==signal.rubricVersion)throw Error('INCOMPATIBLE_EVIDENCE_VERSION');
  if(!review.reviewId?.trim()||!review.reviewerId?.trim()
   ||!Number.isSafeInteger(review.revision)||review.revision<1
   ||!['manager','admin'].includes(review.reviewerRole)
   ||!['accepted_for_consideration','rejected'].includes(review.disposition)
   ||(review.autonomyObserved!==null&&!['recognition','guided','independent'].includes(review.autonomyObserved))
   ||!validDate(review.reviewedAt,now))throw Error('INVALID_HUMAN_REVIEW');
  const history=revisions.get(review.candidateKey)??new Map<number,DecisionHumanReview>();
  const previous=history.get(review.revision);
  if(previous&&JSON.stringify(previous)!==JSON.stringify(review))
   throw Error('CONFLICTING_REVIEW_REVISION');
  history.set(review.revision,review);
  revisions.set(review.candidateKey,history);
 }
 const latest=new Map<string,DecisionHumanReview>();
 for(const [key,history] of revisions){
  const ordered=[...history.values()].sort((a,b)=>a.revision-b.revision);
  for(let i=1;i<ordered.length;i++){
   if(preciseTime(ordered[i].reviewedAt)<preciseTime(ordered[i-1].reviewedAt))
    throw Error('INCONSISTENT_REVIEW_CHRONOLOGY');
  }
  latest.set(key,ordered[ordered.length-1]);
 }
 return signals.map(signal=>{
  const review=latest.get(signal.candidateKey);
  return {
   candidateKey:signal.candidateKey,competencyKey:signal.competencyKey,criterionKey:signal.criterionKey,
   subjectUserId:signal.subjectUserId,organizationId:signal.organizationId,independentKey:signal.independentKey,
   scenarioId:signal.scenarioId,scenarioVersion:signal.scenarioVersion,rubricVersion:signal.rubricVersion,
   attemptId:signal.attemptId,sourceEventId:signal.sourceEventId,nodeId:signal.nodeId,
   reviewState:review?(review.disposition==='rejected'?'rejected' as const:'reviewed_for_consideration' as const)
    :'pending_review' as const,
   reviewId:review?.reviewId??null,reviewRevision:review?.revision??null,reviewedAt:review?.reviewedAt??null,
   autonomyObserved:review?.autonomyObserved??null,contributesToCanonicalLevel:false as const,
   provenance:signal.provenance,
  };
 });
}
