import {requireLaboratoryPermission} from './access.ts';
import type {LaboratoryAccessSource} from './contracts.ts';
import type {TeamAggregate} from './team-simulation.ts';
import type {EvaluationJournal} from './evaluation.ts';

/** Closed, immutable monthly COHORT facts from the existing organization, team and academy stores. */
export type MonthlyLaboratoryFacts = {
  organizationId: string;
  cohortMonth: string; // YYYY-MM of the assignment creation cohort
  sealedAt: string; // A trusted adapter guarantees no later updates to this snapshot
  activeMemberIds: string[];
  assignments: TeamAggregate[];
  evaluations: EvaluationJournal[];
  trainingAssignments: {userId: string; activityKey: string; completed: boolean}[];
};
export interface SealedCorporateAnalyticsSource {
  /** RLS-scoped, server-originated facts; MUST NOT accept client-supplied rows or filters. */
  getSealedCohort(organizationId: string, cohortMonth: string): Promise<MonthlyLaboratoryFacts | null>;
}
export type CorporateMetricKey =
  'decisionParticipation'|'scenarioCompletion'|'humanReview'|'trainingCoverage'|'trainingCompletion';
export type SafeMetric = {percent: number|null; status: 'released'|'suppressed'};
/** Additive version tag for dashboard consumers (maestro 4). */
export const CORPORATE_ANALYTICS_CONTRACT = 'detroid.enterprise.analytics/v1' as const;
export type CorporateAnalyticsReport = {
  contract: typeof CORPORATE_ANALYTICS_CONTRACT;
  organizationId: string;
  cohortMonth: string;
  basis: 'sealed_monthly_creation_cohort';
  privacy: {threshold: 5; percentageGranularity: 10; breakdowns: 'disabled'};
  metrics: Record<CorporateMetricKey, SafeMetric>;
  trends: Record<CorporateMetricKey, 'up'|'flat'|'down'|'suppressed'>;
};
const METRICS: readonly CorporateMetricKey[] = [
  'decisionParticipation','scenarioCompletion','humanReview','trainingCoverage','trainingCompletion',
];
const ID=/^[A-Za-z0-9_-]{1,100}$/;
const MONTH=/^\d{4}-(0[1-9]|1[0-2])$/;
const TIME=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;
function fail(): never {throw new Error('ANALYTICS_SOURCE_INVALID');}
function checkId(id: unknown): id is string {return typeof id==='string'&&ID.test(id)&&!['__proto__','constructor','prototype'].includes(id);}
function time(value: unknown): number {
  if(typeof value!=='string'||!TIME.test(value))fail();
  const n=Date.parse(value);
  if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,19)!==value.slice(0,19))fail();
  return n;
}
export function previousCohortMonth(month:string):string {
  if(!MONTH.test(month))throw new Error('INVALID_ANALYTICS_MONTH');
  const [year,m]=month.split('-').map(Number);
  const prior=new Date(Date.UTC(year,m-2,1));
  return String(prior.getUTCFullYear())+'-'+String(prior.getUTCMonth()+1).padStart(2,'0');
}
function afterCohort(month:string):number {
  const [year,m]=month.split('-').map(Number);
  return Date.UTC(year,m,1);
}
/** Both the positive AND complementary populations must meet k. Never emit raw counts. */
export function disclosureSafeRate(numerator:number,denominator:number):SafeMetric {
  if(!Number.isSafeInteger(numerator)||!Number.isSafeInteger(denominator)||numerator<0||denominator<0||numerator>denominator)fail();
  if(denominator<10||numerator<5||denominator-numerator<5)return {percent:null,status:'suppressed'};
  const rounded=Math.round(100*numerator/denominator/10)*10;
  if(rounded===0||rounded===100)return {percent:null,status:'suppressed'};
  return {percent:rounded,status:'released'};
}
function aggregateFacts(facts:MonthlyLaboratoryFacts,organizationId:string,month:string,at:number):Record<CorporateMetricKey,SafeMetric> {
  if(!facts||facts.organizationId!==organizationId||facts.cohortMonth!==month||!MONTH.test(month)||
    !Array.isArray(facts.activeMemberIds)||!Array.isArray(facts.assignments)||!Array.isArray(facts.evaluations)||
    !Array.isArray(facts.trainingAssignments)||time(facts.sealedAt)<afterCohort(month)||time(facts.sealedAt)>at)fail();
  const members=new Set<string>();
  for(const member of facts.activeMemberIds){if(!checkId(member)||members.has(member))fail();members.add(member);}
  const assigned=new Set<string>(),deciders=new Set<string>(),completed=new Set<string>(),reviewed=new Set<string>();
  const assignmentIds=new Map<string,TeamAggregate>();
  for(const assignment of facts.assignments){
    if(!assignment||assignment.organizationId!==organizationId||!checkId(assignment.teamId)||!checkId(assignment.assignmentId)||
      assignmentIds.has(assignment.assignmentId)||!Array.isArray(assignment.seats)||!Array.isArray(assignment.decisions)||
      !Array.isArray(assignment.audit)||!['pending','active','closed'].includes(assignment.status)||
      !assignment.audit.some(a=>a.action==='create'&&typeof a.at==='string'&&a.at.startsWith(month+'-')))fail();
    assignmentIds.set(assignment.assignmentId,assignment);
    const seats=new Set<string>();
    for(const seat of assignment.seats){if(!seat||!members.has(seat.userId)||!checkId(seat.fictionalActorId)||seats.has(seat.userId))fail();seats.add(seat.userId);assigned.add(seat.userId);}
    for(const decision of assignment.decisions){if(!decision||!seats.has(decision.userId)||!decision.command||!checkId(decision.command.requestId))fail();deciders.add(decision.userId);}
    if(assignment.status==='closed')for(const seat of seats)completed.add(seat);
  }
  const evalAssignmentIds=new Set<string>();
  for(const evaluation of facts.evaluations){
    if(!evaluation||evaluation.organizationId!==organizationId||!checkId(evaluation.teamId)||
      !checkId(evaluation.assignmentId)||evalAssignmentIds.has(evaluation.assignmentId))fail();
    const linked=assignmentIds.get(evaluation.assignmentId);
    if(!linked||linked.teamId!==evaluation.teamId||linked.status!=='closed'||!Array.isArray(evaluation.submissions))fail();
    evalAssignmentIds.add(evaluation.assignmentId);
    const seats=new Set(linked.seats.map(s=>s.userId));const submitted=new Set<string>();
    for(const submission of evaluation.submissions){
      if(!submission||!seats.has(submission.participantId)||submitted.has(submission.participantId)||
        !['submitted','needs_changes','reviewed'].includes(submission.status))fail();
      submitted.add(submission.participantId);
      if(submission.status==='reviewed'){
        if(submission.review?.outcome!=='reviewed'||!checkId(submission.review.reviewerId))fail();
        reviewed.add(submission.participantId);
      }
    }
  }
  const trainingAssigned=new Set<string>(),trainingCompleted=new Set<string>(),trainingKeys=new Set<string>();
  for(const item of facts.trainingAssignments){
    if(!item||!members.has(item.userId)||!checkId(item.activityKey)||typeof item.completed!=='boolean')fail();
    const key=item.userId+'\u0000'+item.activityKey;
    if(trainingKeys.has(key))fail();trainingKeys.add(key);
    trainingAssigned.add(item.userId);if(item.completed)trainingCompleted.add(item.userId);
  }
  return {
    decisionParticipation:disclosureSafeRate(deciders.size,assigned.size),
    scenarioCompletion:disclosureSafeRate(completed.size,assigned.size),
    humanReview:disclosureSafeRate(reviewed.size,assigned.size),
    trainingCoverage:disclosureSafeRate(trainingAssigned.size,members.size),
    trainingCompletion:disclosureSafeRate(trainingCompleted.size,trainingAssigned.size),
  };
}
/** Pure projection. No team/role/person/scenario filters, IDs, exact counts or raw decisions in results. */
export function corporateAnalyticsProjection(
  current:MonthlyLaboratoryFacts,previous:MonthlyLaboratoryFacts,
  organizationId:string,month:string,now:string,
):CorporateAnalyticsReport {
  if(!checkId(organizationId)||!MONTH.test(month))throw new Error('INVALID_ANALYTICS_REQUEST');
  const at=time(now);
  if(at<=afterCohort(month))throw new Error('ANALYTICS_PERIOD_NOT_SEALED');
  const metrics=aggregateFacts(current,organizationId,month,at);
  const earlier=aggregateFacts(previous,organizationId,previousCohortMonth(month),at);
  const trends={} as CorporateAnalyticsReport['trends'];
  for(const key of METRICS){
    const a=metrics[key].percent,b=earlier[key].percent;
    trends[key]=a===null||b===null?'suppressed':a===b?'flat':a>b?'up':'down';
  }
  return {contract:CORPORATE_ANALYTICS_CONTRACT,organizationId,cohortMonth:month,basis:'sealed_monthly_creation_cohort',
    privacy:{threshold:5,percentageGranularity:10,breakdowns:'disabled'},metrics,trends};
}
/** Not a forecast: apply an explicit hypothetical percentage-point uplift ONLY to a released coarse indicator. */
export function hypotheticalParticipation(released:SafeMetric,upliftPoints:0|5|10|15|20):{kind:'hypothetical';percent:number}|null {
  if(![0,5,10,15,20].includes(upliftPoints)||released.status!=='released'||released.percent===null||
    !Number.isInteger(released.percent)||released.percent<0||released.percent>100||released.percent%10!==0)return null;
  return {kind:'hypothetical',percent:Math.min(100,released.percent+upliftPoints)};
}
export function corporateAnalyticsService(deps:{access:LaboratoryAccessSource;source:SealedCorporateAnalyticsSource;clock?:()=>string}){
  return {async report(authenticatedActorId:string,organizationId:string,month:string):Promise<CorporateAnalyticsReport>{
    if(!checkId(organizationId)||!MONTH.test(month))throw new Error('INVALID_ANALYTICS_REQUEST');
    // Lab 'read' is not a generic team invite/branding grant; org-scoped data only.
    await requireLaboratoryPermission(deps.access,authenticatedActorId,{organizationId},'read');
    const [current,previous]=await Promise.all([
      deps.source.getSealedCohort(organizationId,month),
      deps.source.getSealedCohort(organizationId,previousCohortMonth(month)),
    ]);
    if(!current||!previous)throw new Error('ANALYTICS_UNAVAILABLE');
    const report=corporateAnalyticsProjection(current,previous,organizationId,month,(deps.clock??(()=>new Date().toISOString()))());
    // Refresh current permission before returning. SQL/RLS must also protect the reads.
    await requireLaboratoryPermission(deps.access,authenticatedActorId,{organizationId},'read');
    return report;
  }};
}
