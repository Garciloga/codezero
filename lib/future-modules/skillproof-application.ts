import { openSkillProofReview, transitionSkillProofReview,
  type ProofReviewRecord, type ProofReviewCommand, type AuthorizedReviewActor,
} from './skillproof-review.ts';
import type { SkillProofRequest, VerifiedEvidenceFact } from './skillproof.ts';
import { validId } from './shared.ts';

/** This is a server application contract, not a browser authorization helper.
 * Repository operations must be implemented by one transactional SQL operation
 * that rechecks membership, evidence revisions, actor and expected revision.
 * A successful compare-and-swap is confirmed only by the database response.
 */
export type EvolutionPrincipal = { readonly userId: string; readonly authenticated: true };
export type ActiveReviewMembership = {
  readonly organizationId: string; readonly userId: string;
  readonly active: true; readonly role: 'owner'|'admin'|'manager'|'supervisor'|'employee';
};
export type SkillProofRepository = {
  /** Reads MUST use caller JWT + RLS, never service-role browser access. */
  membership(userId:string, organizationId:string): Promise<ActiveReviewMembership|null>;
  /** The implementation must fetch evidence from an independent server source. */
  evidence(organizationId:string, subjectUserId:string, ids:readonly string[]):Promise<readonly VerifiedEvidenceFact[]>;
  read(organizationId:string, proofId:string):Promise<ProofReviewRecord|null>;
  /** Implementations MUST atomically authorize, revalidate and append audit.
   * Returning success without a DB transaction violates this interface. */
  insert(record:ProofReviewRecord):Promise<'written'|'exists'|'denied'>;
  compareAndAppend(previous:ProofReviewRecord, next:ProofReviewRecord,
    action:ProofReviewCommand):Promise<'written'|'conflict'|'denied'>;
};
export type EvolutionServiceResult<T> =
  | {readonly ok:true;readonly value:T}
  | {readonly ok:false;readonly reason:'FORBIDDEN'|'NOT_FOUND'|'CONFLICT'|'INVALID_REQUEST'|'INVALID_EVIDENCE'|'UNAVAILABLE'};
const ok=<T>(value:T):EvolutionServiceResult<T>=>({ok:true,value});
const fail=<T=never>(reason:Exclude<EvolutionServiceResult<T>,{ok:true}>['reason']):EvolutionServiceResult<T>=>({ok:false,reason});
const reviewers = new Set(['owner','admin','manager','supervisor']);

async function liveActor(db:SkillProofRepository,principal:EvolutionPrincipal,org:string,
  action:'open'|'approve'|'reject'|'revoke'):Promise<AuthorizedReviewActor|null>{
  if (!principal || principal.authenticated!==true || !validId(principal.userId) || !validId(org)) return null;
  const membership=await db.membership(principal.userId,org);
  if (!membership || membership.active!==true || membership.userId!==principal.userId ||
      membership.organizationId!==org) return null;
  if (action==='open') return {organizationId:org,userId:principal.userId,mayReview:false,mayRevoke:false};
  if(!reviewers.has(membership.role))return null;
  return {organizationId:org,userId:principal.userId,mayReview:true,
    mayRevoke:['owner','admin'].includes(membership.role)};
}

/** Opens a pending review from server-read, versioned evidence. Never writes an
 * attestation or a credential. Request metadata cannot authorize the actor. */
export async function openPendingSkillProof(db:SkillProofRepository,principal:EvolutionPrincipal,
  input:Pick<SkillProofRequest,'organizationId'|'subjectUserId'|'competencyId'> & {
    proofId:string; evidenceIds:readonly string[]; now:string;
  }):Promise<EvolutionServiceResult<ProofReviewRecord>>{
  try {
    if(!input || !validId(input.proofId)||!validId(input.organizationId)||
       !validId(input.subjectUserId)||!validId(input.competencyId)||
       !Array.isArray(input.evidenceIds)||input.evidenceIds.length<2||input.evidenceIds.length>50||
       new Set(input.evidenceIds).size!==input.evidenceIds.length||
       !input.evidenceIds.every(validId))return fail('INVALID_REQUEST');
    // An individual can request their own review; a manager cannot silently
    // open a new review for someone else without their knowledge.
    if(principal?.userId!==input.subjectUserId || !await liveActor(db,principal,input.organizationId,'open')) return fail('FORBIDDEN');
    const items=await db.evidence(input.organizationId,input.subjectUserId,input.evidenceIds);
    if(items.length!==input.evidenceIds.length ||
       new Set(items.map(x=>x.evidenceId)).size!==items.length ||
       items.some(x=>!input.evidenceIds.includes(x.evidenceId)))return fail('INVALID_EVIDENCE');
    const reviewed=openSkillProofReview(input.proofId,principal.userId,{
      organizationId:input.organizationId,subjectUserId:input.subjectUserId,
      competencyId:input.competencyId,reviewedAt:input.now,evidence:items,
    });
    if(!reviewed.ok)return fail('INVALID_EVIDENCE');
    const status=await db.insert(reviewed.value);
    return status==='written'?ok(reviewed.value):fail(status==='exists'?'CONFLICT':'FORBIDDEN');
  }catch{return fail('UNAVAILABLE');}
}

/** A typed facade over the database transaction. This must never be called
 * with a user-supplied actor ID or a service-role DB client. */
export async function decideSkillProof(db:SkillProofRepository,principal:EvolutionPrincipal,input:{
  organizationId:string;proofId:string;actionId:string;kind:'approve'|'reject'|'revoke';
  expectedRevision:number;reasonCode:string;now:string;
}):Promise<EvolutionServiceResult<ProofReviewRecord>>{
  try{
    if(!input||!validId(input.organizationId)||!validId(input.proofId)||
       !validId(input.actionId)||!validId(input.reasonCode)||
       !['approve','reject','revoke'].includes(input.kind)||
       !Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<1)return fail('INVALID_REQUEST');
    const actor=await liveActor(db,principal,input.organizationId,input.kind);
    if(!actor)return fail('FORBIDDEN');
    const current=await db.read(input.organizationId,input.proofId);
    if(!current||current.organizationId!==input.organizationId)return fail('NOT_FOUND');
    const command:ProofReviewCommand={actionId:input.actionId,kind:input.kind,
      reviewerUserId:principal.userId,decidedAt:input.now,
      expectedRevision:input.expectedRevision,reasonCode:input.reasonCode};
    const evidence=input.kind==='approve'
      ? await db.evidence(current.organizationId,current.subjectUserId,current.sources.map(s=>s.evidenceId))
      :undefined;
    const outcome=transitionSkillProofReview(current,command,actor,evidence);
    if(!outcome.ok)return fail(['STALE_REVISION','DUPLICATE_ACTION'].includes(outcome.reason)?'CONFLICT':
      ['INVALID_EVIDENCE','STALE_EVIDENCE'].includes(outcome.reason)?'INVALID_EVIDENCE':'FORBIDDEN');
    if(outcome.value===current)return ok(current); // Exact idempotent replay only
    const write=await db.compareAndAppend(current,outcome.value,command);
    return write==='written'?ok(outcome.value):fail(write==='conflict'?'CONFLICT':'FORBIDDEN');
  }catch{return fail('UNAVAILABLE');}
}
