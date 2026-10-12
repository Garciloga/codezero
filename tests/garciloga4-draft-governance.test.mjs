import test from "node:test";
import assert from "node:assert/strict";
import {permittedSyntheticScope,moderateSyntheticPeerReview,
 privatePortfolioDescriptor,summarizeTeamChallenge} from "../lib/garciloga4-draft-governance.ts";
const manager={userId:"manager_demo",organizationId:"org_demo",role:"manager"};
const reviewer={userId:"reviewer_demo",organizationId:"org_demo",role:"reviewer"};
const grant=(purpose,subjectId,who=manager)=>({
 organizationId:"org_demo",granteeId:who.userId,subjectId,purpose,
 active:true,verifiedFromDatabase:true
});
test("O07: least privilege blocks cross org and elevated roles on evidence",()=>{
 assert.equal(permittedSyntheticScope({principal:manager,organizationId:"org_demo",
   subjectId:"learner_demo",action:"view_assigned_evidence"}),false);
 assert.equal(permittedSyntheticScope({principal:manager,organizationId:"org_demo",
   subjectId:"learner_demo",action:"view_assigned_evidence",
   grant:grant("view_assigned_evidence","learner_demo")}),true);
 assert.equal(permittedSyntheticScope({principal:manager,organizationId:"another_org",
   subjectId:"learner_demo",action:"view_assigned_evidence",
   grant:grant("view_assigned_evidence","learner_demo")}),false);
 assert.equal(permittedSyntheticScope({principal:{...manager,role:"finance"},organizationId:"org_demo",
   subjectId:"learner_demo",action:"view_assigned_evidence",
   grant:grant("view_assigned_evidence","learner_demo")}),false);
 assert.equal(permittedSyntheticScope({principal:{...manager,role:"owner"},organizationId:"org_demo",
   subjectId:"learner_demo",action:"view_assigned_evidence",
   grant:grant("view_assigned_evidence","learner_demo")}),false);
 assert.equal(permittedSyntheticScope({principal:{...manager,role:"learner"},organizationId:"org_demo",
   subjectId:"learner_demo",action:"view_own_learning"}),false);
 assert.equal(permittedSyntheticScope({principal:{userId:"learner_demo",organizationId:"org_demo",role:"learner"},
   organizationId:"org_demo",subjectId:"learner_demo",action:"view_own_learning"}),true);
});
const review={reviewId:"rv-001",projectId:"project_demo",
 reviewerId:"learner_peer",authorId:"learner_owner",organizationId:"org_demo",
 rubricVersion:"version1",dimensionScores:[4,3,4,4,3],evidenceReferences:["note","demo"],
 moderation:"pending",moderatorId:null};
test("P05: peer review requires independent reviewer and human reviewer approval",()=>{
 const approved=moderateSyntheticPeerReview({review,moderator:reviewer,approve:true,
   verifiedModeratorGrant:grant("review_assigned_project","project_demo",reviewer)});
 assert.equal(approved.moderation,"approved");
 assert.equal(approved.moderatorId,reviewer.userId);
 assert.equal(approved.automaticGrade,false);
 assert.throws(()=>moderateSyntheticPeerReview({review,moderator:reviewer,approve:true,
   verifiedModeratorGrant:null}),/PEER_MODERATION_DENIED/);
 assert.throws(()=>moderateSyntheticPeerReview({review:{...review,reviewerId:"learner_owner"},
   moderator:reviewer,approve:true,verifiedModeratorGrant:grant("review_assigned_project","project_demo",reviewer)}),/INVALID_PEER_REVIEW/);
 assert.throws(()=>moderateSyntheticPeerReview({review:{...review,organizationId:"other_org"},
   moderator:reviewer,approve:true,verifiedModeratorGrant:grant("review_assigned_project","project_demo",reviewer)}),/PEER_MODERATION_DENIED/);
});
test("P04/P08/R06: portfolio is private, owned and includes only independently reviewed permitted artifacts",()=>{
 const args={learnerId:"learner_1",requesterId:"learner_1",organizationId:"org_demo",
  approvedIndividualArtifacts:[
   {artifactId:"portfolio-safe",reviewedByHuman:true,orgRestricted:false,hasCriticalError:false},
   {artifactId:"client-sensitive",reviewedByHuman:true,orgRestricted:true,hasCriticalError:false},
   {artifactId:"not-reviewed",reviewedByHuman:false,orgRestricted:false,hasCriticalError:false},
   {artifactId:"critical-error",reviewedByHuman:true,orgRestricted:false,hasCriticalError:true}
  ]};
 const x=privatePortfolioDescriptor(args);
 assert.deepEqual(x.artifactIds,["portfolio-safe"]);
 assert.equal(x.shareUrl,null);
 assert.equal(x.public,false);
 assert.throws(()=>privatePortfolioDescriptor({...args,requesterId:"other_person"}),/PRIVATE_PORTFOLIO_ACCESS_DENIED/);
});
test("R04: team challenge uses trusted membership, only aggregate private scoring",()=>{
 const args={organizationId:"org_demo",teamId:"team_demo",challengeId:"q1-case",
 approvedMembershipIds:["learner_1","learner_2"],
 rows:[{organizationId:"org_demo",teamId:"team_demo",challengeId:"q1-case",
 userId:"learner_1",completed:true,reviewed:true,criticalError:false}]};
 const report=summarizeTeamChallenge(args);
 assert.equal(report.reviewedCompletions,1);
 assert.equal(report.eligibleTeamSize,2);
 assert.equal(report.individualRanking,false);
 assert.throws(()=>summarizeTeamChallenge({...args,rows:[{...args.rows[0],organizationId:"other_org"}]}),/CHALLENGE_TENANT_MISMATCH/);
 assert.throws(()=>summarizeTeamChallenge({...args,rows:[{...args.rows[0],userId:"learner_3"}]}),/CHALLENGE_TENANT_MISMATCH/);
});
