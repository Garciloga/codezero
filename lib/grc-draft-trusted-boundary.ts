import {assessDraftSubmission,type VerifiedActor,type VerifiedSubmission,type ReviewInput} from "./grc-draft-server-review.ts";

/** Draft-only integration seam. This module makes NO writes, fetches NO secrets,
 * and cannot unlock production progress.
 * An HTTP handler MUST resolve sessionUserId from verified server-side Auth,
 * never from request body or user_metadata, and must use a trusted repository.
 */
export interface TrustedGrcDraftReader{
 getCurrentActor(sessionUserId:string):Promise<VerifiedActor|null>;
 getStoredSubmission(submissionId:string):Promise<VerifiedSubmission|null>;
}
export type ReviewPreviewRequest={submissionId:string;review:ReviewInput};
export async function previewTrustedGrcDraftReview(
 authenticatedSessionUserId:string|null,
 request:ReviewPreviewRequest,
 reader:TrustedGrcDraftReader,
 now:Date=new Date()
){
 const rejected=(reason:string)=>({status:"denied" as const,reason,canWriteProgress:false,assessment:null});
 if(!authenticatedSessionUserId?.trim())return rejected("verified_session_required");
 if(!request?.submissionId||typeof request.submissionId!=="string")return rejected("submission_reference_required");
 if(!request.review||typeof request.review!=="object")return rejected("review_input_required");
 const actor=await reader.getCurrentActor(authenticatedSessionUserId);
 // Reject server-side actor identity mismatches, stale membership and wrong tenancy.
 if(!actor||actor.userId!==authenticatedSessionUserId||!actor.active)return rejected("actor_not_verified");
 const submission=await reader.getStoredSubmission(request.submissionId);
 if(!submission||submission.id!==request.submissionId)return rejected("submission_not_found");
 const checked=assessDraftSubmission(actor,submission,request.review,now);
 if(!checked.allowed)return rejected(checked.reason||"rubric_review_denied");
 return {
  status:"requires_independent_human_commit" as const,
  reason:"No progress is stored until the separate trusted, transactional ledger has passed real Auth/RLS QA",
  canWriteProgress:false,
  assessment:checked.assessment
 };
}
