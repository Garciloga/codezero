import {evaluateDraftReview, type DraftReview} from "./draft-review-policy.ts";

/**
 * Draft-only server boundary. Caller must resolve actor and membership from
 * verified server-side authentication/database records, NEVER request JSON.
 * No database writes or production progress updates occur here.
 */
export type VerifiedActor = {
  userId: string;
  tenantId: string;
  active: boolean;
  role: "owner"|"admin"|"manager"|"instructor"|"reviewer"|"learner";
};
export type VerifiedSubmission = {
  id: string;
  tenantId: string;
  learnerId: string;
  level: number;
  requiredPracticeIds: string[];
  completedPracticeIds: string[];
  verifiedEvidenceReferences: string[];
};
export type ReviewInput = {
  competencyScores: Record<string,number>;
  criticalErrors: string[];
  observedAt: string|null;
};
export function assessDraftSubmission(
 actor: VerifiedActor|null,
 submission: VerifiedSubmission,
 input: ReviewInput,
 now: Date = new Date()
) {
 const denied=(reason:string)=>({allowed:false,reason,assessment:null});
 if(!actor?.userId||!actor.tenantId||!actor.active) return denied("unauthenticated_or_inactive");
 if(!["owner","admin","instructor","reviewer"].includes(actor.role)) return denied("reviewer_role_required");
 if(actor.tenantId!==submission.tenantId) return denied("cross_tenant_forbidden");
 if(actor.userId===submission.learnerId) return denied("self_review_forbidden");
 if(!submission.id||!submission.learnerId) return denied("invalid_submission");
 if(!Number.isInteger(submission.level)||submission.level<1||submission.level>15) return denied("invalid_level");
 if(!Array.isArray(input.criticalErrors)||!Array.isArray(submission.verifiedEvidenceReferences)) return denied("invalid_evidence");
 const observed=Date.parse(input.observedAt||"");
 if(!Number.isFinite(observed)||observed>now.getTime()) return denied("invalid_review_timestamp");
 const review:DraftReview={
  traineeId:submission.learnerId,
  reviewerId:actor.userId,
  level:submission.level,
  requiredPracticeIds:submission.requiredPracticeIds,
  completedPracticeIds:submission.completedPracticeIds,
  evidenceReferences:submission.verifiedEvidenceReferences,
  competencyScores:input.competencyScores,
  criticalErrors:input.criticalErrors,
  observedAt:input.observedAt
 };
 const assessment=evaluateDraftReview(review);
 return {allowed:assessment.readyForHumanReviewedDraftProgress,reason:assessment.reasons.join(",")||null,assessment};
}
