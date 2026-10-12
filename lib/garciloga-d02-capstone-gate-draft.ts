/** D02: non-scoring preliminary evidence triage for approved rubric proposals.
 * This is NOT a grading engine: it cannot approve, certify, or unlock progress.
 * Caller must load profiles from trusted private repository data, not submitted JSON.
 */
export type DraftCapstoneProfile={
 id:string;
 requirementChecklist:string[];
 criticalErrorExamples:string[];
};
export type SyntheticCapstoneObservation={
 evidenceArtifactNames:string[];
 criticalErrors:string[];
 reviewerId:string|null;
 learnerId:string;
};
export function precheckPrivateCapstone(profile:DraftCapstoneProfile,review:SyntheticCapstoneObservation){
 const deny=(reason:string)=>({readyForHumanReview:false,status:"needs_revision" as const,reason,canPass:false,canIssueCertificate:false});
 if(!/^A0[1-9]$/.test(profile?.id||"")||!Array.isArray(profile?.requirementChecklist)||
 profile.requirementChecklist.length!==3||new Set(profile.requirementChecklist).size!==3)return deny("invalid_rubric_profile");
 if(!review||!Array.isArray(review.evidenceArtifactNames)||!Array.isArray(review.criticalErrors))return deny("invalid_submission");
 if(review.criticalErrors.length>0)return {readyForHumanReview:false,status:"blocked_critical_error" as const,
 reason:"critical_error_requires_independent_review",canPass:false,canIssueCertificate:false};
 if(!review.learnerId||!review.reviewerId||review.learnerId===review.reviewerId)return deny("independent_reviewer_required");
 if(new Set(review.evidenceArtifactNames).size!==review.evidenceArtifactNames.length)return deny("duplicate_evidence");
 if(profile.requirementChecklist.some(required=>!review.evidenceArtifactNames.includes(required)))return deny("missing_required_evidence");
 return {readyForHumanReview:true,status:"pending_independent_human_review" as const,reason:null,canPass:false,canIssueCertificate:false};
}
