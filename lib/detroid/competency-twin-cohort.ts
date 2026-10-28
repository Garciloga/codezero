import {COMPETENCIES, type CompetencyKey} from '../competency-matrix.ts';
import type {canonicalCompetencyView} from './competency-view.ts';
import {utcAfter,utcBefore} from './utc-precision.ts';

type CanonicalView=ReturnType<typeof canonicalCompetencyView>;
export type AuthorizedCohortMember={
  userId:string;organizationId:string;
  /** Result of the existing canonical academic reader, never user JSON. */
  view:CanonicalView;
};
export type AuthorizedCohortSnapshot={
  organizationId:string;cohortKey:string;asOf:string;
  complete:true;members:readonly AuthorizedCohortMember[];
};
export type CohortViewer={
  actorUserId:string;organizationId:string;
  canReadAggregateLearningCoverage:boolean;
};
export type CohortLearningScenario={
  id:string;
  /** Hypothetical training capacity only: NOT assignments or persons. */
  seats:readonly {competency:CompetencyKey;count:number}[];
};
export type CohortCoverageCell={
  competency:CompetencyKey;
  eligibleMembers:number;
  observedReviewedCoverage:number|null;
  insufficientOrUnknown:number|null;
  privacy:'released'|'suppressed_small_cell';
  /** No proficiency, average grade or identified member is exposed. */
  measurement:'canonical_evidence_coverage_only';
};
export type CohortScenarioResult={
  id:string;trainingSeatCapacity:{competency:CompetencyKey;seats:number}[];
  possibleFutureValidatedMembers:null;
  expectedProductivity:null;
  assignsTraining:false;
};
export type PrivateCohortTwin={
  contractVersion:1;kind:'cohort_learning_capacity_what_if';
  organizationId:string;cohortKey:string;asOf:string;
  audience:'authorized_organization_aggregate';
  population:{eligibleMembers:number;minimumCohortSize:10;smallCellThreshold:5};
  baseline:CohortCoverageCell[];scenarios:CohortScenarioResult[];
  forecastValidatedSkills:false;forecastPerformance:false;rankPeople:false;
  personnelDecisionAllowed:false;changesLearningRecords:false;
};
const ID=/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const validDate=(v:unknown):v is string=>typeof v==='string'&&
 /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/.test(v)&&
 !v.startsWith('0000')&&Number.isFinite(Date.parse(v))&&
 new Date(v).toISOString().slice(0,19)===v.slice(0,19);
const KEYS=Object.keys(COMPETENCIES) as CompetencyKey[];
/** This is NOT an access-control or anonymity guarantee on its own.
 * Only a trusted server can construct and authorize this complete cohort.
 * Server must apply RLS, active membership, query budgeting and prevent
 * repeated overlapping group requests from revealing suppressed values.
 */
export function simulateCohortLearningCapacity(input:{
 viewer:CohortViewer;snapshot:AuthorizedCohortSnapshot;
 scenarios:readonly CohortLearningScenario[];now?:Date;
}):PrivateCohortTwin{
 const {viewer,snapshot,scenarios}=input,now=input.now??new Date();
 if(!viewer?.actorUserId?.trim()||!viewer.organizationId?.trim()||
   viewer.canReadAggregateLearningCoverage!==true)throw Error('FORBIDDEN');
 if(!Number.isFinite(now.getTime()))throw Error('INVALID_COHORT_CLOCK');
 if(!snapshot||snapshot.complete!==true||
   snapshot.organizationId!==viewer.organizationId||!ID.test(snapshot.cohortKey||'')||
   !validDate(snapshot.asOf)||utcAfter(snapshot.asOf,now.toISOString())||
   utcBefore(snapshot.asOf,new Date(now.getTime()-120000).toISOString()))
   throw Error('COHORT_SNAPSHOT_UNAVAILABLE');
 if(!Array.isArray(snapshot.members)||snapshot.members.length<10||
   snapshot.members.length>5000||!Array.isArray(scenarios)||
   scenarios.length<1||scenarios.length>3)throw Error('COHORT_UNAVAILABLE');
 const ids=new Set<string>();
 const counts=new Map<CompetencyKey,number>(KEYS.map(key=>[key,0]));
 for(const member of snapshot.members){
   if(!member||!member.userId?.trim()||ids.has(member.userId)||
     member.organizationId!==snapshot.organizationId||
     member.view?.context?.kind!=='organization'||
     member.view.context.id!==snapshot.organizationId||
     member.view.contractVersion!==1||member.view.readAt!==snapshot.asOf||
     !Array.isArray(member.view.competencies)||
     member.view.competencies.length!==KEYS.length)
     throw Error('INVALID_COHORT_MEMBER');
   ids.add(member.userId);
   const seen=new Set<string>();
   for(const row of member.view.competencies){
     if(!row||!Object.hasOwn(COMPETENCIES,row.key)||seen.has(row.key)||
       row.name!==COMPETENCIES[row.key as CompetencyKey]||
       !Array.isArray(row.sourceRefs)||
       new Set(row.sourceRefs).size!==row.sourceRefs.length||
       row.sourceRefs.some((ref:unknown)=>typeof ref!=='string'||!ref.trim())||
       !Number.isSafeInteger(row.evidenceCount)||row.evidenceCount<0||
       row.evidenceCount!==row.sourceRefs.length||
       !Number.isSafeInteger(row.independentCaseCount)||row.independentCaseCount<0||
       row.independentCaseCount>row.evidenceCount||
       (row.lastReviewedAt!==null&&(!validDate(row.lastReviewedAt)||
         utcAfter(row.lastReviewedAt,snapshot.asOf)))||
       (row.validatedLevel!==null&&(!Number.isInteger(row.validatedLevel)||
         row.validatedLevel<1||row.validatedLevel>4||
         (row.validatedLevel>=3&&
          (row.independentCaseCount<3||row.lastReviewedAt===null)))))
       throw Error('INVALID_COHORT_COVERAGE');
     seen.add(row.key);
     // Only level 3+ verified under the existing human-review rubric; not talent rank.
     if(row.validatedLevel!==null&&row.validatedLevel>=3&&row.independentCaseCount>=3)
       counts.set(row.key,(counts.get(row.key)??0)+1);
   }
 }
 const n=snapshot.members.length;
 const baseline=KEYS.map(key=>{
   const covered=counts.get(key)??0,uncovered=n-covered;
   const released=covered>=5&&uncovered>=5;
   return {competency:key,eligibleMembers:n,
     observedReviewedCoverage:released?covered:null,
     insufficientOrUnknown:released?uncovered:null,
     privacy:released?'released' as const:'suppressed_small_cell' as const,
     measurement:'canonical_evidence_coverage_only' as const};
 });
 const scenarioIds=new Set<string>();
 const projections:CohortScenarioResult[]=scenarios.map(scenario=>{
   if(!scenario||!ID.test(scenario.id)||scenarioIds.has(scenario.id)||
     !Array.isArray(scenario.seats)||scenario.seats.length>10)
     throw Error('INVALID_COHORT_SCENARIO');
   scenarioIds.add(scenario.id);
   const targets=new Set<string>();
   const authorizedSeats:CohortLearningScenario['seats']=scenario.seats;
   const trainingSeatCapacity=authorizedSeats.map(item=>{
     if(!item||!Object.hasOwn(COMPETENCIES,item.competency)||
       targets.has(item.competency)||!Number.isSafeInteger(item.count)||
       item.count<0||item.count>n)throw Error('INVALID_COHORT_CAPACITY');
     targets.add(item.competency);
     return {competency:item.competency,seats:item.count};
   }).sort((a,b)=>a.competency.localeCompare(b.competency));
   return {id:scenario.id,trainingSeatCapacity,
     possibleFutureValidatedMembers:null,expectedProductivity:null,
     assignsTraining:false as const};
 }).sort((a,b)=>a.id.localeCompare(b.id));
 return {contractVersion:1,kind:'cohort_learning_capacity_what_if',
   organizationId:snapshot.organizationId,cohortKey:snapshot.cohortKey,
   asOf:snapshot.asOf,audience:'authorized_organization_aggregate',
   population:{eligibleMembers:n,minimumCohortSize:10,smallCellThreshold:5},
   baseline,scenarios:projections,forecastValidatedSkills:false,
   forecastPerformance:false,rankPeople:false,
   personnelDecisionAllowed:false,changesLearningRecords:false};
}
