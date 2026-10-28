import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';
import type {AdaptiveAcademyPlan} from './adaptive-academy.ts';
import type {PrivateDetroidPassportProjection} from './passport-projection.ts';
import {utcAfter,utcBefore} from './utc-precision.ts';

/** Read-only personal WHAT-IF planner, not a prediction of ability or employment.
 * Inputs must be derived by the authorized F passport and D/E academy pipeline.
 * Caller checks live membership, entitlement, RLS and permission per request. */
export type TwinViewer={
 actorUserId:string;subjectUserId:string;organizationId:string|null;
 canInspectOwnDevelopment:boolean;
};
export type TwinScenario={id:string;activityIds:readonly string[]};
export type TwinCompetencyBaseline={
 key:CompetencyKey;name:string;validatedLevel:number|null;
 requiredLevel:number|null;independentCases:number;
 /** Arithmetic shortfall to the MINIMUM number of distinct cases in the
  * existing rubric, not evidence that the future cases will qualify. */
 minimumCaseCountShortfall:number;
 measuredGap:boolean|null;
 sourceEvidenceCount:number;
 detroidPendingReviewCount:number;
};
export type TwinScenarioRow={
 key:CompetencyKey;baselineValidatedLevel:number|null;
 targetedByCandidateActions:number;
 futureValidatedLevel:null;
 futureResult:'unknown_requires_review';
};
export type TwinScenarioProjection={
 id:string;actions:{activityId:string;action:'start'|'resume'|'revise';
  source:'published_course'|'role_training'|'detroid_scenario';
  targetedCompetencies:CompetencyKey[]}[];
 addressedCompetencies:number;denominatorCanonicalCompetencies:number;
 newlyAddressedRelativeToNoPlan:number;
 rows:TwinScenarioRow[];
 forecastsPerformance:false;forecastsMastery:false;
 assignsActivities:false;enrollsUsers:false;awardsCompetencies:false;
};
export type PrivateCompetencyTwin={
 contractVersion:1;kind:'competency_development_what_if';
 audience:'owner_private';shareable:false;
 subjectUserId:string;organizationId:string|null;
 asOf:string;profileVersion:number|null;
 baseline:TwinCompetencyBaseline[];
 scenarios:TwinScenarioProjection[];
 assumptions:readonly [
  'proposals_not_completed',
  'practice_does_not_establish_competency',
  'future_independent_evidence_requires_human_review',
  'missing_evidence_is_unknown_not_inability',
 ];
 uncertainty:'future_skill_not_estimable';
 measuredPerformance:false;personnelDecisionAllowed:false;
 changesLearningRecords:false;certificationsChanged:false;
};
/** Clock of a trusted read, not permission to cache or bypass a fresh auth check. */
const timestamp=(s:unknown):s is string=>typeof s==='string'&&
 /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(s)&&
 !s.startsWith('0000')&&Number.isFinite(Date.parse(s))&&
 new Date(s).toISOString().slice(0,19)===s.slice(0,19);
const fresh=(s:unknown,now:Date)=>timestamp(s)&&!utcAfter(s,now.toISOString())&&
 !utcBefore(s,new Date(now.getTime()-120000).toISOString());
const scenarioId=/^[a-z][a-z0-9_-]{0,79}$/;

/** No future level, score, ROI, employability or invented probability.
 * Only the number of authorized planned activities targeting each canonical
 * competency changes between scenarios. The baseline NEVER changes. */
export function simulateCompetencyDevelopment(input:{
 viewer:TwinViewer;passport:PrivateDetroidPassportProjection;
 academy:AdaptiveAcademyPlan;scenarios:readonly TwinScenario[];now?:Date;
}):PrivateCompetencyTwin{
 const {viewer,passport,academy,scenarios}=input,now=input.now??new Date();
 if(!viewer?.actorUserId?.trim()||viewer.actorUserId!==viewer.subjectUserId||
   viewer.canInspectOwnDevelopment!==true||!viewer.subjectUserId?.trim()||
   (viewer.organizationId!==null&&!viewer.organizationId?.trim()))
   throw Error('FORBIDDEN');
 if(!Number.isFinite(now.getTime()))throw Error('INVALID_TWIN_TIME');
 if(!passport||passport.contractVersion!==1||passport.visibility!=='owner_private'||
   passport.shareable!==false||passport.changesAcademicEvidence!==false||
   passport.certificationsChanged!==false||
   passport.subjectUserId!==viewer.subjectUserId||
   passport.organizationId!==viewer.organizationId||
   !fresh(passport.generatedFrom,now))throw Error('PASSPORT_UNAVAILABLE');
 if(!academy||academy.contractVersion!==1||academy.changesLearningRecords!==false||
   academy.evaluationType!=='learning_navigation_only'||
   academy.scope?.subjectUserId!==viewer.subjectUserId||
   academy.scope?.organizationId!==viewer.organizationId||
   !fresh(academy.generatedAt,now)||
   utcAfter(passport.generatedFrom,academy.generatedAt))
   throw Error('ACADEMY_UNAVAILABLE');
 if(!Array.isArray(passport.competencies)||!Array.isArray(academy.nextSteps)||
   !Array.isArray(scenarios)||scenarios.length<1||scenarios.length>4||
   passport.competencies.length!==Object.keys(COMPETENCIES).length||
   academy.nextSteps.length>5)throw Error('INVALID_TWIN_INPUT');
 const byKey=new Map<CompetencyKey,PrivateDetroidPassportProjection['competencies'][number]>();
 for(const row of passport.competencies){
   if(!row||!Object.hasOwn(COMPETENCIES,row.key)||byKey.has(row.key)||
      row.name!==COMPETENCIES[row.key]||
      (row.canonicalValidatedLevel!==null&&(!Number.isInteger(row.canonicalValidatedLevel)||
        row.canonicalValidatedLevel<1||row.canonicalValidatedLevel>4||
        (row.canonicalValidatedLevel>=3&&
          (row.independentCaseCount<3||!timestamp(row.lastReviewedAt)||
           utcAfter(row.lastReviewedAt,passport.generatedFrom)))))||
      (row.requiredLevel!==null&&(!Number.isInteger(row.requiredLevel)||
        row.requiredLevel<0||row.requiredLevel>4))||
      !Number.isSafeInteger(row.independentCaseCount)||row.independentCaseCount<0||
      !Array.isArray(row.canonicalEvidence)||
      row.independentCaseCount>row.canonicalEvidence.length||
      row.canonicalEvidence.some((source:unknown)=>!source||typeof source!=='object'||
        !('evidenceId' in source)||typeof source.evidenceId!=='string'||
        !source.evidenceId.trim())||
      new Set(row.canonicalEvidence.map((source:unknown)=>
        source&&typeof source==='object'&&'evidenceId' in source
          ? source.evidenceId:null)).size!==
        row.canonicalEvidence.length||
      !row.detroid||!Number.isSafeInteger(row.detroid.pendingReview)||
      row.detroid.pendingReview<0||row.detroid.contributesToValidatedLevel!==false)
      throw Error('INVALID_TWIN_BASELINE');
   byKey.set(row.key,row);
 }
 const baseline=(Object.keys(COMPETENCIES) as CompetencyKey[]).map(key=>{
   const row=byKey.get(key)!;
   return {
     key,name:COMPETENCIES[key],validatedLevel:row.canonicalValidatedLevel,
     requiredLevel:row.requiredLevel,independentCases:row.independentCaseCount,
     minimumCaseCountShortfall:Math.max(0,3-row.independentCaseCount),
     measuredGap:row.canonicalValidatedLevel!==null&&row.canonicalValidatedLevel>=3&&
       row.independentCaseCount>=3&&
       row.requiredLevel!==null?row.canonicalValidatedLevel<row.requiredLevel:null,
     sourceEvidenceCount:row.canonicalEvidence.length,
     detroidPendingReviewCount:row.detroid.pendingReview,
   };
 });
 const available=new Map<string,AdaptiveAcademyPlan['nextSteps'][number]>();
 for(const step of academy.nextSteps){
   if(!step||typeof step.activityId!=='string'||!step.activityId.trim()||
      available.has(step.activityId)||!Number.isInteger(step.publishedVersion)||
      step.publishedVersion<1||!['start','resume','revise'].includes(step.action)||
      !Array.isArray(step.competencies)||!step.competencies.length||
      new Set(step.competencies).size!==step.competencies.length||
      step.competencies.some(key=>!byKey.has(key))||
      step.requiresUserAction!==true||step.assignsActivity!==false||
      step.enrollsUser!==false||step.awardsCompetency!==false||
      step.approvesReview!==false||
      !fresh(step.provenance?.catalogCheckedAt,now)||
      !fresh(step.provenance?.historyCheckedAt,now)||
      !fresh(step.provenance?.coverageReadAt,now)||
      step.provenance.coverageReadAt!==passport.generatedFrom||
      step.provenance.catalogCheckedAt!==passport.generatedFrom||
      step.provenance.historyCheckedAt!==passport.generatedFrom)
      throw Error('INVALID_ACADEMY_STEP');
   available.set(step.activityId,step);
 }
 const scenarioIds=new Set<string>();
 const typedScenarios:readonly TwinScenario[]=scenarios;
 const projected:TwinScenarioProjection[]=typedScenarios.map(scenario=>{
   if(!scenario||!scenarioId.test(scenario.id)||scenarioIds.has(scenario.id)||
     !Array.isArray(scenario.activityIds)||scenario.activityIds.length>5||
     new Set(scenario.activityIds).size!==scenario.activityIds.length||
     scenario.activityIds.some(id=>typeof id!=='string'||!available.has(id)))
     throw Error('UNAUTHORIZED_TWIN_SCENARIO');
   scenarioIds.add(scenario.id);
   const activityIds:readonly string[]=scenario.activityIds;
   const selected=[...activityIds].sort().map(id=>available.get(id)!);
   const counts=new Map<CompetencyKey,number>();
   for(const step of selected)
     for(const key of step.competencies)counts.set(key,(counts.get(key)??0)+1);
   const rows: TwinScenarioRow[]=baseline.map(row=>({
     key:row.key,baselineValidatedLevel:row.validatedLevel,
     targetedByCandidateActions:counts.get(row.key)??0,
     futureValidatedLevel:null,
     futureResult:'unknown_requires_review',
   }));
   return {
     id:scenario.id,
     actions:selected.map(step=>({activityId:step.activityId,action:step.action,
       source:step.source,targetedCompetencies:[...step.competencies].sort()})),
     addressedCompetencies:counts.size,
     denominatorCanonicalCompetencies:baseline.length,
     newlyAddressedRelativeToNoPlan:counts.size,
     rows,forecastsPerformance:false as const,forecastsMastery:false as const,
     assignsActivities:false as const,enrollsUsers:false as const,awardsCompetencies:false as const,
   };
 }).sort((a,b)=>a.id.localeCompare(b.id));
 return {contractVersion:1,kind:'competency_development_what_if',
   audience:'owner_private',shareable:false,subjectUserId:viewer.subjectUserId,
   organizationId:viewer.organizationId,asOf:passport.generatedFrom,
   profileVersion:passport.profileVersion,baseline,scenarios:projected,
   assumptions:['proposals_not_completed','practice_does_not_establish_competency',
     'future_independent_evidence_requires_human_review',
     'missing_evidence_is_unknown_not_inability'] as const,
   uncertainty:'future_skill_not_estimable',measuredPerformance:false,
   personnelDecisionAllowed:false,changesLearningRecords:false,certificationsChanged:false};
}
