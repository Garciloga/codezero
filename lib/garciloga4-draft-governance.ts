/**
 * Draft only: P04/P05/P08, O07/O09/O11, R04/R05/R06.
 * A caller may provide ONLY grants verified with fresh DB authorization and RLS.
 * This policy is defense-in-depth but NOT a substitute for database isolation.
 */
export type StaffRole="owner"|"manager"|"reviewer"|"finance"|"support"|"learner";
export type Action="view_own_learning"|"view_assigned_evidence"|"review_assigned_project"
 |"read_private_finance"|"manage_support_issue"|"manage_team_challenge";
export type Principal={userId:string;organizationId:string;role:StaffRole};
export type ExplicitGrant={organizationId:string;granteeId:string;subjectId:string;
 purpose:Action;active:boolean;verifiedFromDatabase:true};
const actionRoles:Readonly<Record<Action,readonly StaffRole[]>>={
 view_own_learning:["learner","manager","reviewer","finance","support","owner"],
 view_assigned_evidence:["manager","reviewer"],
 review_assigned_project:["reviewer"],
 read_private_finance:["finance","owner"],
 manage_support_issue:["support","owner"],
 manage_team_challenge:["manager"]
};
export function permittedSyntheticScope(input:{
 principal:Principal;subjectId:string;organizationId:string;action:Action;
 grant?:ExplicitGrant|null
}):boolean{
 const {principal,subjectId,organizationId,action,grant}=input;
 if(!principal?.userId||!principal.organizationId||!subjectId||!organizationId
    ||!Object.hasOwn(actionRoles,action)||principal.organizationId!==organizationId
    ||!actionRoles[action].includes(principal.role))return false;
 if(action==="view_own_learning")return principal.userId===subjectId;
 if(action==="read_private_finance"||action==="manage_support_issue")
   return subjectId===organizationId;
 // Grant is mandatory: even the owner does NOT inherit evidence access.
 return Boolean(grant?.active===true&&grant.verifiedFromDatabase===true
   &&grant.organizationId===organizationId
   &&grant.granteeId===principal.userId
   &&grant.subjectId===subjectId&&grant.purpose===action);
}
export type PeerReviewDraft={
 reviewId:string;projectId:string;reviewerId:string;authorId:string;
 organizationId:string;rubricVersion:string;dimensionScores:readonly number[];
 evidenceReferences:readonly string[];
 moderation:"pending"|"approved"|"rejected";
 moderatorId:string|null;
};
export function moderateSyntheticPeerReview(input:{
 review:PeerReviewDraft;moderator:Principal;approve:boolean;
 verifiedModeratorGrant:ExplicitGrant|null
}){
 const {review,moderator,approve,verifiedModeratorGrant}=input;
 if(review.moderation!=="pending"||review.moderatorId!==null
   ||!review.reviewId||!review.projectId||!review.rubricVersion
   ||review.reviewerId===review.authorId||review.reviewerId===moderator.userId
   ||!Array.isArray(review.dimensionScores)||review.dimensionScores.length!==5
   ||!review.dimensionScores.every(n=>Number.isInteger(n)&&n>=0&&n<=4)
   ||!Array.isArray(review.evidenceReferences)||review.evidenceReferences.length<2)
   throw Error("INVALID_PEER_REVIEW");
 if(!permittedSyntheticScope({principal:moderator,organizationId:review.organizationId,
   subjectId:review.projectId,action:"review_assigned_project",grant:verifiedModeratorGrant}))
   throw Error("PEER_MODERATION_DENIED");
 return {...review,moderation:approve?"approved" as const:"rejected" as const,
   moderatorId:moderator.userId,
   educationalFeedbackOnly:true as const,automaticGrade:false as const};
}
export function privatePortfolioDescriptor(input:{
 learnerId:string;requesterId:string;organizationId:string;
 approvedIndividualArtifacts:readonly {artifactId:string;reviewedByHuman:boolean;
    orgRestricted:boolean;hasCriticalError:boolean;}[]
}){
 if(!input.learnerId||input.learnerId!==input.requesterId
   ||!input.organizationId||input.approvedIndividualArtifacts.length>50)
   throw Error("PRIVATE_PORTFOLIO_ACCESS_DENIED");
 const seen=new Set<string>();const visible:string[]=[];
 for(const a of input.approvedIndividualArtifacts){
  if(!a.artifactId||seen.has(a.artifactId))throw Error("INVALID_PORTFOLIO_ARTIFACT");
  seen.add(a.artifactId);
  if(a.reviewedByHuman&&!a.orgRestricted&&!a.hasCriticalError)visible.push(a.artifactId);
 }
 return {ownerId:input.learnerId,artifactIds:visible,
  shareUrl:null as null,public:false as const,exportRequiresAuthenticatedSession:true as const};
}
export type ChallengeSubmission={organizationId:string;teamId:string;
 userId:string;challengeId:string;completed:boolean;reviewed:boolean;criticalError:boolean};
export function summarizeTeamChallenge(input:{
 organizationId:string;teamId:string;challengeId:string;
 approvedMembershipIds:readonly string[];rows:readonly ChallengeSubmission[]
}){
 const {organizationId,teamId,challengeId,approvedMembershipIds,rows}=input;
 if(!organizationId||!teamId||!challengeId
   ||!approvedMembershipIds.length||approvedMembershipIds.length>200
   ||new Set(approvedMembershipIds).size!==approvedMembershipIds.length)
   throw Error("INVALID_CHALLENGE_SCOPE");
 const members=new Set(approvedMembershipIds),ids=new Set<string>();let completions=0;
 for(const r of rows){
  if(r.organizationId!==organizationId||r.teamId!==teamId
    ||r.challengeId!==challengeId||!members.has(r.userId)||ids.has(r.userId))
    throw Error("CHALLENGE_TENANT_MISMATCH");
  ids.add(r.userId);
  if(r.completed&&r.reviewed&&!r.criticalError)completions++;
 }
 return {teamId,challengeId,eligibleTeamSize:members.size,reviewedCompletions:completions,
    publicLeaderboard:false as const,individualRanking:false as const};
}
