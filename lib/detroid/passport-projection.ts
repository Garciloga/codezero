import {COMPETENCIES, type CompetencyEvidence, type CompetencyKey} from '../competency-matrix.ts';
import {passportStatus} from '../professional-passport.ts';
import type {canonicalCompetencyView} from './competency-view.ts';
import type {ReviewedCompetencyLink} from './reviewed-competency-links.ts';
import {utcAfter,utcBefore} from './utc-precision.ts';

type CanonicalView=ReturnType<typeof canonicalCompetencyView>;
export type PrivatePassportScope={
  actorUserId:string;subjectUserId:string;organizationId:string|null;
  canReadPassport:boolean;canReadDetroidReviews:boolean;
};
export type AuthorizedPassportEvidence={
  subjectUserId:string;organizationId:string|null;readAt:string;complete:true;
  records:readonly CompetencyEvidence[];
};
export type AuthorizedPassportDetroidReviews={
  subjectUserId:string;organizationId:string|null;readAt:string;complete:true;
  links:readonly ReviewedCompetencyLink[];
};
export type PassportEvidenceSource={
  evidenceId:string;activityKey:string;observedAt:string;
  kind:CompetencyEvidence['kind'];
  reviewSource:'human'|'self'|'automatic';
  /** This is a source reference, NOT a fresh grade or certificate. */
  provenance:'existing_academic_history';
};
export type PassportDetroidReview={
  candidateKey:string;attemptId:string;nodeId:string;scenarioId:string;
  scenarioVersion:number;rubricVersion:string;
  state:ReviewedCompetencyLink['reviewState'];
  reviewedAt:string|null;
  reviewId:string|null;reviewRevision:number|null;
  independentCaseKey:string;
  provenance:{sourceType:'detroid_committed_decision';sourceKey:string;simulated:true};
  /** A review of a proposed link is NOT proof of accepted academic credit. */
  canonicalCreditEstablished:false;
};
export type PrivatePassportCompetency={
  key:CompetencyKey;name:string;
  status:ReturnType<typeof passportStatus>;
  canonicalValidatedLevel:number|null;
  requiredLevel:number|null;independentCaseCount:number;
  canonicalEvidence:PassportEvidenceSource[];
  lastReviewedAt:string|null;
  detroid:{
    pendingReview:number;reviewedForConsideration:number;rejected:number;
    events:PassportDetroidReview[];
    contributesToValidatedLevel:false;
  };
};
export type PrivateDetroidPassportProjection={
  contractVersion:1;visibility:'owner_private';
  subjectUserId:string;organizationId:string|null;
  generatedFrom:string;profileVersion:number|null;
  competencies:PrivatePassportCompetency[];
  demonstratedCompetencies:number;
  certificatesIssued:0;certificationsChanged:false;
  changesAcademicEvidence:false;shareable:false;
};
const stamp=(v:unknown):v is string=>typeof v==='string'
 &&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(v)
 &&!v.startsWith('0000')&&Number.isFinite(Date.parse(v))
 &&new Date(v).toISOString().slice(0,19)===v.slice(0,19);
const scopeMatches=(scope:PrivatePassportScope,u:string,o:string|null)=>
 scope.subjectUserId===u&&scope.organizationId===o;
const verifiedClock=(value:string,now:Date)=>
 stamp(value)&&!utcAfter(value,now.toISOString())&&
 !utcBefore(value,new Date(now.getTime()-120000).toISOString());

/** Owner-private, read-only view for the EXISTING /pasaporte.
 * All snapshots MUST be fetched via the same authorized academic/RLS read.
 * Never expose to employer dashboards or a public portfolio without a
 * separate, explicit privacy review and sharing consent.
 * This function does not convert Detroid review links to CompetencyEvidence. */
export function projectDetroidPassport(input:{
  scope:PrivatePassportScope;canonical:CanonicalView;
  academic:AuthorizedPassportEvidence;
  detroid:AuthorizedPassportDetroidReviews;now?:Date;
}):PrivateDetroidPassportProjection{
 const {scope,canonical,academic,detroid}=input;
 const now=input.now??new Date();
 if(!scope?.subjectUserId?.trim()||scope.actorUserId!==scope.subjectUserId
   ||(scope.organizationId!==null&&!scope.organizationId.trim())
   ||scope.canReadPassport!==true||scope.canReadDetroidReviews!==true)throw Error('FORBIDDEN');
 if(!Number.isFinite(now.getTime()))throw Error('INVALID_READ_TIME');
 if(!academic||academic.complete!==true||!detroid||detroid.complete!==true
   ||!scopeMatches(scope,academic.subjectUserId,academic.organizationId)
   ||!scopeMatches(scope,detroid.subjectUserId,detroid.organizationId)
   ||!verifiedClock(academic.readAt,now)||!verifiedClock(detroid.readAt,now))
   throw Error('PASSPORT_SNAPSHOT_UNAVAILABLE');
 if(!canonical||!verifiedClock(canonical.readAt,now)||
   canonical.contractVersion!==1||
   (scope.organizationId===null
     ?canonical.context?.kind!=='individual'||canonical.context.id!==null
     :canonical.context?.kind!=='organization'||canonical.context.id!==scope.organizationId))
   throw Error('PASSPORT_CANONICAL_UNAVAILABLE');
 // A common read barrier prevents mixing snapshots across human corrections.
 if(canonical.readAt!==academic.readAt||academic.readAt!==detroid.readAt)
   throw Error('INCONSISTENT_PASSPORT_READ');
 if(!Array.isArray(canonical.competencies)||!Array.isArray(academic.records)
   ||!Array.isArray(detroid.links)||academic.records.length>50000||
   detroid.links.length>5000)throw Error('INVALID_PASSPORT_SNAPSHOT');
 const byEvidenceId=new Map<string,CompetencyEvidence>();
 for(const record of academic.records){
   if(!record||!scopeMatches(scope,record.user_id,record.organization_id))
     throw Error('FORBIDDEN');
   if(!record.id?.trim()||byEvidenceId.has(record.id)||
     !stamp(record.observed_at)||utcAfter(record.observed_at,academic.readAt)
     ||!['manager','admin','auto','self'].includes(record.review_source)
     ||!['exercise','deliverable','project','capstone'].includes(record.kind)
     ||!record.competency_scores||typeof record.competency_scores!=='object')
     throw Error('INVALID_PASSPORT_EVIDENCE');
   byEvidenceId.set(record.id,record);
 }
 const byKey=new Map<CompetencyKey,CanonicalView['competencies'][number]>();
 for(const row of canonical.competencies){
   if(!row||!Object.hasOwn(COMPETENCIES,row.key)||byKey.has(row.key)
     ||row.name!==COMPETENCIES[row.key as CompetencyKey]
     ||!Array.isArray(row.sourceRefs)||new Set(row.sourceRefs).size!==row.sourceRefs.length
     ||!Number.isInteger(row.independentCaseCount)||row.independentCaseCount<0
     ||!Number.isInteger(row.evidenceCount)||row.evidenceCount<0
     ||row.evidenceCount!==row.sourceRefs.length
     ||row.independentCaseCount>row.evidenceCount
     ||(row.lastReviewedAt!==null&&(!stamp(row.lastReviewedAt)||utcAfter(row.lastReviewedAt,canonical.readAt)))
     ||(row.validatedLevel!==null&&(!Number.isInteger(row.validatedLevel)||
       row.validatedLevel<1||row.validatedLevel>4||
       (row.validatedLevel>=3&&
         (row.independentCaseCount<3||row.lastReviewedAt===null))))
     ||(row.requiredLevel!==null&&(!Number.isInteger(row.requiredLevel)||
       row.requiredLevel<0||row.requiredLevel>4)))
     throw Error('INVALID_CANONICAL_PASSPORT_VIEW');
   for(const ref of row.sourceRefs){
     const academicRow=byEvidenceId.get(ref);
     if(!academicRow||!Number.isInteger(academicRow.competency_scores[row.key])||
       Number(academicRow.competency_scores[row.key])<0||
       Number(academicRow.competency_scores[row.key])>4)
       throw Error('MISSING_CANONICAL_SOURCE');
   }
   byKey.set(row.key,row);
 }
 if(byKey.size!==Object.keys(COMPETENCIES).length)throw Error('INCOMPLETE_CANONICAL_PASSPORT');
 const detroidByKey=new Map<CompetencyKey,ReviewedCompetencyLink[]>();
 const candidateIds=new Set<string>();
 for(const link of detroid.links){
   if(!link||!scopeMatches(scope,link.subjectUserId,link.organizationId))
     throw Error('FORBIDDEN');
   if(!byKey.has(link.competencyKey)||!link.candidateKey?.trim()||
     candidateIds.has(link.candidateKey)||
     link.contributesToCanonicalLevel!==false||
     link.provenance?.sourceType!=='detroid_committed_decision'||
     link.provenance.sourceKey!==link.candidateKey||link.provenance.simulated!==true||
     !link.independentKey?.trim()||!link.attemptId?.trim()||!link.nodeId?.trim()||
     !link.scenarioId?.trim()||!Number.isSafeInteger(link.scenarioVersion)||
     link.scenarioVersion<1||!link.rubricVersion?.trim()||
     !['pending_review','reviewed_for_consideration','rejected'].includes(link.reviewState)||
     (link.reviewState==='pending_review'
       ? link.reviewId!==null||link.reviewRevision!==null||link.reviewedAt!==null
       : !link.reviewId?.trim()||!Number.isSafeInteger(link.reviewRevision)||
         (link.reviewRevision??0)<1||!stamp(link.reviewedAt)||
         utcAfter(link.reviewedAt,detroid.readAt)))
     throw Error('INVALID_DETROID_PASSPORT_LINK');
   candidateIds.add(link.candidateKey);
   const matched=detroidByKey.get(link.competencyKey)??[];
   matched.push(link);detroidByKey.set(link.competencyKey,matched);
 }
 const competencies=(Object.keys(COMPETENCIES) as CompetencyKey[]).map(key=>{
   const row=byKey.get(key)!;
   const canonicalEvidence:PassportEvidenceSource[]=row.sourceRefs.map(id=>{
     const record=byEvidenceId.get(id)!;
     return {evidenceId:id,activityKey:record.activity_key,observedAt:record.observed_at,
       kind:record.kind,
       reviewSource:record.review_source==='manager'||record.review_source==='admin'
         ?'human' as const:record.review_source==='self'?'self' as const:'automatic' as const,
       provenance:'existing_academic_history' as const};
   }).sort((a,b)=>b.observedAt.localeCompare(a.observedAt)||a.evidenceId.localeCompare(b.evidenceId));
   const links=[...(detroidByKey.get(key)??[])].sort((a,b)=>
     a.candidateKey.localeCompare(b.candidateKey));
   const events:PassportDetroidReview[]=links.map(link=>({
     candidateKey:link.candidateKey,attemptId:link.attemptId,nodeId:link.nodeId,
     scenarioId:link.scenarioId,scenarioVersion:link.scenarioVersion,
     rubricVersion:link.rubricVersion,
     state:link.reviewState,reviewedAt:link.reviewedAt,reviewId:link.reviewId,
     reviewRevision:link.reviewRevision,independentCaseKey:link.independentKey,
     provenance:{sourceType:'detroid_committed_decision',sourceKey:link.candidateKey,simulated:true},
     canonicalCreditEstablished:false,
   }));
   return {key,name:COMPETENCIES[key],
     status:passportStatus(row.validatedLevel??0,row.independentCaseCount),
     canonicalValidatedLevel:row.validatedLevel,requiredLevel:row.requiredLevel,
     independentCaseCount:row.independentCaseCount,canonicalEvidence,
     lastReviewedAt:row.lastReviewedAt,
     detroid:{pendingReview:links.filter(l=>l.reviewState==='pending_review').length,
       reviewedForConsideration:links.filter(l=>l.reviewState==='reviewed_for_consideration').length,
       rejected:links.filter(l=>l.reviewState==='rejected').length,events,
       contributesToValidatedLevel:false as const},
   };
 });
 return {contractVersion:1,visibility:'owner_private',
   subjectUserId:scope.subjectUserId,organizationId:scope.organizationId,
   generatedFrom:canonical.readAt,profileVersion:canonical.profileVersion,
   competencies,
   demonstratedCompetencies:competencies.filter(c=>c.status.key==='demonstrated').length,
   certificatesIssued:0,certificationsChanged:false,
   changesAcademicEvidence:false,shareable:false};
}
