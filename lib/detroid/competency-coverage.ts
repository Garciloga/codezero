import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';
import type {canonicalCompetencyView} from './competency-view.ts';
import type {DecisionSignalScope} from './decision-signals.ts';
import type {ReviewedCompetencyLink} from './reviewed-competency-links.ts';
import {utcAfter} from './utc-precision.ts';
export type CoverageState='sufficient'|'incomplete'|'pending_review'|'no_evidence';
const isTimestamp=(value:unknown):value is string=>
 typeof value==='string'&&
 /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(value)&&
 !value.startsWith('0000')&&Number.isFinite(Date.parse(value))&&
 new Date(value).toISOString().slice(0,19)===value.slice(0,19);
type CanonicalView=ReturnType<typeof canonicalCompetencyView>;

/** Pure coverage/read model. Caller must supply authorized, freshly read snapshots.
 * Never confuse missing data, pending reviews or rejected evidence with failure. */
export function diagnoseCompetencyCoverage(
 view:CanonicalView,links:readonly ReviewedCompetencyLink[],scope:DecisionSignalScope,
){
 if(scope?.canRead!==true||!scope.userId?.trim()||(scope.organizationId!==null&&!scope.organizationId?.trim())
  ||(scope.organizationId===null?(view?.context?.kind!=='individual'||view.context.id!==null)
   :(view?.context?.kind!=='organization'||view.context.id!==scope.organizationId)))throw Error('FORBIDDEN');
 if(!view||!Array.isArray(view.competencies)||!Array.isArray(links)||
   view.contractVersion!==1||!isTimestamp(view.readAt))
   throw Error('INVALID_CANONICAL_VIEW');
 const candidateKeys=new Set<string>();
 for(const link of links){
  if(!link||link.subjectUserId!==scope.userId||link.organizationId!==scope.organizationId)
   throw Error('FORBIDDEN');
  if(!link.candidateKey?.trim()||candidateKeys.has(link.candidateKey)||
    !Object.hasOwn(COMPETENCIES,link.competencyKey)||
    !['pending_review','reviewed_for_consideration','rejected'].includes(link.reviewState)||
    link.contributesToCanonicalLevel!==false||
    link.provenance?.sourceType!=='detroid_committed_decision'||
    link.provenance.simulated!==true||
    link.provenance.sourceKey!==link.candidateKey||
    (link.reviewState==='pending_review'
      ? link.reviewId!==null||link.reviewRevision!==null||link.reviewedAt!==null
      : !link.reviewId?.trim()||!Number.isSafeInteger(link.reviewRevision)||
        (link.reviewRevision??0)<1||!isTimestamp(link.reviewedAt)||
        utcAfter(link.reviewedAt,view.readAt)))
   throw Error('INVALID_DETROID_COVERAGE_LINK');
  candidateKeys.add(link.candidateKey);
 }
 const keys=new Set<string>();
 for(const row of view.competencies){
  if(!row||!Object.hasOwn(COMPETENCIES,row.key)||keys.has(row.key)||
    row.name!==COMPETENCIES[row.key as CompetencyKey]||
    (row.validatedLevel!==null&&
      (!Number.isInteger(row.validatedLevel)||
       row.validatedLevel<1||row.validatedLevel>4))||
    (row.requiredLevel!==null&&
      (!Number.isInteger(row.requiredLevel)||
       row.requiredLevel<0||row.requiredLevel>4))||
    !['sufficient','insufficient','pending_review'].includes(row.coverageState)||
    (row.validatedLevel===null
      ? row.coverageState==='sufficient'
      : row.coverageState!=='sufficient')||
    !Array.isArray(row.sourceRefs)||
    row.sourceRefs.some(ref=>typeof ref!=='string'||!ref.trim())||
    new Set(row.sourceRefs).size!==row.sourceRefs.length||
    !Number.isSafeInteger(row.independentCaseCount)||row.independentCaseCount<0||
    !Number.isSafeInteger(row.evidenceCount)||row.evidenceCount<0||
    row.evidenceCount!==row.sourceRefs.length||
    row.independentCaseCount>row.evidenceCount||
    (row.lastReviewedAt!==null&&(!isTimestamp(row.lastReviewedAt)||
      utcAfter(row.lastReviewedAt,view.readAt)))||
    (row.validatedLevel!==null&&row.validatedLevel>=3&&
      (row.independentCaseCount<3||row.lastReviewedAt===null)))
    throw Error('INVALID_CANONICAL_VIEW');
  keys.add(row.key);
 }
 if(keys.size!==Object.keys(COMPETENCIES).length)throw Error('INVALID_CANONICAL_VIEW');
 const competencies=view.competencies.map(row=>{
  const current=links.filter(l=>l.competencyKey===row.key);
  const pending=current.filter(l=>l.reviewState==='pending_review').length;
  const awaiting=current.filter(l=>l.reviewState==='reviewed_for_consideration').length;
  const rejected=current.filter(l=>l.reviewState==='rejected').length;
  // Level 1/2 may be inferred from auto/guided evidence by the existing rubric.
  // Only level 3+ guarantees a human-reviewed independent achievement.
  const state:CoverageState=row.validatedLevel!==null&&row.validatedLevel>=3&&row.independentCaseCount>=3?'sufficient'
   :row.evidenceCount>0?'incomplete':(row.coverageState==='pending_review'||pending+awaiting>0)?'pending_review':'no_evidence';
  return {
   key:row.key as CompetencyKey,name:COMPETENCIES[row.key],state,
   validatedLevel:row.validatedLevel,requiredLevel:row.requiredLevel,
   // A missing/insufficient assessment never becomes a measured negative gap.
   belowTargetOnReviewedEvidence:state==='sufficient'&&row.requiredLevel!==null
    ?row.validatedLevel!<row.requiredLevel:null,
   independentCaseCount:row.independentCaseCount,canonicalEvidenceCount:row.evidenceCount,
   pendingReviewCount:pending,awaitingCanonicalReconciliationCount:awaiting,rejectedReviewCount:rejected,
   sourceRefs:row.sourceRefs,decisionSourceKeys:current.map(l=>l.candidateKey),
  };
 });
 return {
  contractVersion:1 as const,context:view.context,readAt:view.readAt,canonicalProfileVersion:view.profileVersion,
  totals:{sufficient:competencies.filter(r=>r.state==='sufficient').length,
   incomplete:competencies.filter(r=>r.state==='incomplete').length,
   pendingReview:competencies.filter(r=>r.state==='pending_review').length,
   noEvidence:competencies.filter(r=>r.state==='no_evidence').length},
  competencies,awardsCompetency:false as const,awardsCertificate:false as const,
 };
}
