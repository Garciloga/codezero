import {aggregateLearningImpact,type LearningImpactObservation,type ImpactAggregate} from './learning-impact.ts';
import {validId,validTimestamp} from './shared.ts';

/**
 * Read-only application boundary. The adapter MUST load a complete, fixed,
 * previously approved cohort and paired assessments using the signed-in user's
 * RLS client. These observations must NOT come from Prisma simulations, user
 * self-assessments, inferred scores, BI daily totals, or ad hoc query filters.
 */
export type ImpactReviewer = {
  readonly userId:string;
  readonly authenticated:true;
};
export type ImpactMembership = {
  readonly userId:string;
  readonly organizationId:string;
  readonly active:true;
  readonly role:'owner'|'admin'|'manager'|'supervisor'|'employee';
};
export type FixedImpactSnapshot = {
  readonly organizationId:string;
  readonly cohortId:string;
  readonly sourceRevision:string;
  readonly readAt:string;
  readonly source:'HUMAN_REVIEWED_PAIRED_ASSESSMENT';
  readonly complete:true;
  readonly cohortMemberCount:number;
  readonly observations:readonly LearningImpactObservation[];
};
export type ImpactReader = {
  membership:(userId:string,organizationId:string)=>Promise<ImpactMembership|null>;
  /** Must be an approved list of fixed cohorts; never arbitrary filtering. */
  approvedCohorts:(userId:string,organizationId:string)=>Promise<readonly string[]>;
  loadFixedSnapshot:(organizationId:string,cohortId:string)=>Promise<FixedImpactSnapshot|null>;
};
export type ImpactReadResult =
 | {readonly ok:true;readonly value:ImpactAggregate&{
     readonly organizationId:string;
     readonly sourceRevision:string;
     readonly readAt:string;
     readonly source:'HUMAN_REVIEWED_PAIRED_ASSESSMENT';
     readonly claimsCausality:false;
   }}
 | {readonly ok:false;readonly reason:'NOT_AVAILABLE'|'INVALID_REQUEST'};
const reject=(reason:'NOT_AVAILABLE'|'INVALID_REQUEST'):ImpactReadResult=>({ok:false,reason});
/**
 * Inaccessible, missing, suppressed and incomplete cohorts return the same
 * NOT_AVAILABLE response, without counts or IDs. No source rows leave here.
 * Fixed cohort configuration avoids user-selectable overlapping filters
 * that might reveal information via repeated subtraction.
 */
export async function readAuthorizedLearningImpact(
  actor:ImpactReviewer|null,
  request:{organizationId:string;cohortId:string},
  deps:ImpactReader,
):Promise<ImpactReadResult>{
  if(!actor?.userId||actor.authenticated!==true||!validId(actor.userId)||
     !request||!validId(request.organizationId)||!validId(request.cohortId)||
     !deps||typeof deps.membership!=='function'||
     typeof deps.approvedCohorts!=='function'||typeof deps.loadFixedSnapshot!=='function')
    return reject('INVALID_REQUEST');
  try{
    const member=await deps.membership(actor.userId,request.organizationId);
    if(!member||member.active!==true||member.userId!==actor.userId||
       member.organizationId!==request.organizationId||
       !['owner','admin'].includes(member.role))return reject('NOT_AVAILABLE');
    const allowed=await deps.approvedCohorts(actor.userId,request.organizationId);
    if(!Array.isArray(allowed)||allowed.length>100||
       new Set(allowed).size!==allowed.length||!allowed.every(validId)||
       !allowed.includes(request.cohortId))return reject('NOT_AVAILABLE');
    const snapshot=await deps.loadFixedSnapshot(request.organizationId,request.cohortId);
    if(!snapshot||snapshot.organizationId!==request.organizationId||
       snapshot.cohortId!==request.cohortId||
       snapshot.complete!==true||snapshot.source!=='HUMAN_REVIEWED_PAIRED_ASSESSMENT'||
       !validId(snapshot.sourceRevision)||!validTimestamp(snapshot.readAt)||
       !Number.isSafeInteger(snapshot.cohortMemberCount)||snapshot.cohortMemberCount<5||
       !Array.isArray(snapshot.observations)||
       snapshot.observations.length!==snapshot.cohortMemberCount)return reject('NOT_AVAILABLE');
    // A fixed cohort may have incomplete assessments; those must not be
    // counted as paired measurements, and at least five paired remain.
    const result=aggregateLearningImpact({
      organizationId:request.organizationId,cohortId:request.cohortId,
      observations:snapshot.observations,
    });
    if(!result.ok)return reject('NOT_AVAILABLE');
    return {ok:true,value:{...result.value,
      organizationId:request.organizationId,sourceRevision:snapshot.sourceRevision,
      readAt:snapshot.readAt,source:snapshot.source,claimsCausality:false}};
  }catch{return reject('NOT_AVAILABLE');}
}
