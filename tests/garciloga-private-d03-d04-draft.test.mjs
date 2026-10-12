import test from "node:test";
import assert from "node:assert/strict";
import {previewPrivateCareerGuidance,previewSyntheticTeamAssignment,SYNTHETIC_ASSIGNMENT_TEMPLATES} from "../lib/garciloga-private-d03-d04-draft.ts";
const evidence=[
 {route:"customer_success",dimension:"communication",evidenceId:"SYN-A",voluntary:true},
 {route:"customer_success",dimension:"planning",evidenceId:"SYN-B",voluntary:true},
 {route:"onboarding",dimension:"diagnosis",evidenceId:"SYN-C",voluntary:true}
];
test("D03: no opt-in means no analysis or results and no manager view",()=>{
 const r=previewPrivateCareerGuidance(false,evidence);
 assert.equal(r.state,"opted_out");assert.deepEqual(r.routes,[]);assert.equal(r.managerVisible,false);
});
test("D03: recommendations require two distinct synthetic, voluntary evidences and are explainable",()=>{
 const r=previewPrivateCareerGuidance(true,[...evidence,evidence[0],
  {route:"technical_support",dimension:"planning",evidenceId:"PRIVATE-NOT-SYN",voluntary:true},
  {route:"onboarding",dimension:"planning",evidenceId:"SYN-D",voluntary:false}]);
 assert.equal(r.routes.length,1);
 assert.equal(r.routes[0].route,"customer_success");
 assert.deepEqual(r.routes[0].observedDimensions,["communication","planning"]);
 assert.equal(r.private,true);assert.equal(r.managerVisible,false);
});
test("D04: templates are only fictional, have no side effects or enrollment",()=>{
 assert.equal(SYNTHETIC_ASSIGNMENT_TEMPLATES.length,3);
 for(const x of SYNTHETIC_ASSIGNMENT_TEMPLATES){
  const p=previewSyntheticTeamAssignment(x);
  assert.equal(p.allowed,true);
  assert.equal(p.progressWritten,false);assert.equal(p.enrollmentCreated,false);assert.equal(p.accessGranted,false);
 }
});
test("D04: real identifiers and invalid courses are rejected",()=>{
 const standard={...SYNTHETIC_ASSIGNMENT_TEMPLATES[0]};
 for(const x of [{...standard,teamId:"actual-team"},
                 {...standard,organisationId:"actual-org"},
                 {...standard,course:"unapproved_program"},
                 {...standard,source:"user_upload"}])
  assert.equal(previewSyntheticTeamAssignment(x).allowed,false);
});
