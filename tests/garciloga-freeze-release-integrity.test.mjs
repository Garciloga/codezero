import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");
const manifest=JSON.parse(read("docs/operations/drafts/garciloga-cierre-scope-20261012.DRAFT.json"));
const academic=JSON.parse(read("docs/academy/garciloga4-A01-A09-individual-review.DRAFT.json"));
const probes=JSON.parse(read("docs/academy/garciloga4-A01-A09-calibration-probes.DRAFT.json"));

test("scope freeze: all 72 items dated, no accidental public/release approvals or hidden Tuesday payment changes",()=>{
 assert.equal(manifest.schemaVersion,1);
 assert.equal(manifest.productionTouched,false);
 assert.equal(manifest.liveStripeTouched,false);
 assert.equal(manifest.productionSupabaseTouched,false);
 assert.equal(manifest.policy.featureFreeze,true);
 assert.equal(manifest.policy.externalMarketingOff,true);
 assert.equal(manifest.records.length,72);
 assert.equal(manifest.academicRubricsApprovedCount,9);
 assert.equal(new Set(manifest.records.map(x=>x.id)).size,72);
 for(const prefix of ["A","B","C","V"]){
   const total={A:20,B:18,C:25,V:9}[prefix];
   assert.deepEqual(manifest.records.filter(x=>x.id.startsWith(prefix)).map(x=>x.id),
      Array.from({length:total},(_,i)=>prefix+String(i+1).padStart(2,"0")));
 }
 for(const row of manifest.records){
   assert.equal(row.scope,"DRAFT_ONLY");
   assert.equal(row.publicReady,false);
   assert.equal(row.productionReady,false);
   assert.equal(row.isolatedLiveTestPassed,false);
   assert.equal(row.developedInThisBatch,false);
   assert.equal(row.plannedFor,(row.id.startsWith("B")&&Number(row.id.slice(1))<=10)?"2026-10-13":"2026-10-12");
   if(row.id.startsWith("V")){
     assert.equal(row.humanCaseVerdict,"APPROVED_RUBRIC_ONLY");
     assert.equal(row.humanReviewer,"owner_isaac");
     assert.equal(row.humanVerdictRecordedAt,"2026-10-12");
     assert.equal(row.reviewedRubricVersion,"proposal_2026_10_12_v1");
     assert.equal(row.approvedTrainingModule,false);
     assert.equal(row.approvedStudentAssessment,false);
   }
 }
});

test("academic closure keeps nine owner-approved rubrics with all calibration probes pending, without credentials",()=>{
 assert.equal(academic.humanRubricsApproved,9);
 assert.equal(probes.humanRubricsApproved,9);
 assert.equal(probes.public,false);
 assert.equal(probes.certificatesIssued,false);
 assert.equal(academic.academicItems.length,9);
 assert.equal(probes.probes.length,9);
 for(let i=0;i<9;i++){
   const item=academic.academicItems[i],p=probes.probes[i];
   assert.equal(item.id,p.id);
   assert.equal(item.humanVerdict,"approved");
   assert.equal(item.individualRubricApprovedByHuman,true);
   assert.equal(item.reviewerId,"owner_isaac");
   assert.equal(item.reviewedVersion,"proposal_2026_10_12_v1");
   assert.equal(item.reviewedAt,"2026-10-12");
   assert.equal(item.studentAssessmentCompleted,false);
   assert.equal(item.reviewerScope,"professional_rubric_approval_only");
   assert.equal(item.publishable,false);
   assert.equal(item.certificateIssuable,false);
   assert.equal(item.comingSoon,true);
   assert.equal(p.verdict,"PENDING");
   assert.equal(p.automaticApproval,false);
   assert.equal(item.reviewProcess.sharedDimensions.reduce((n,d)=>n+d.weight,0),100);
   assert.equal(item.reviewProcess.sharedDimensions.length,5);
   assert.equal(item.reviewProcess.requiredArtifacts.length,3);
   assert.ok(item.reviewProcess.criticalErrorExamples.length>=2);
   assert.equal(item.languages.pt,"hidden_until_review");
   assert.equal(item.languages.fr,"hidden_until_review");
 }
});

test("new feedback and role navigation remain default OFF until real QA",()=>{
 const route=read("app/api/decisions/step/route.ts");
 const home=read("app/inicio/page.tsx");
 const exam=read("app/learn/[level]/exam/page.tsx");
 const role=read("app/positions/page.tsx");
 const preview=read("app/internal/faro-lab-preview/page.tsx");
 assert.match(route,/GARCILOGA_ASSESSMENT_FEEDBACK===\x221\x22/);
 assert.match(route,/GARCILOGA_ASSESSMENT_DEBRIEF===\x221\x22/);
 assert.match(home,/GARCILOGA_ROLE_HOME !== '1'/);
 assert.match(exam,/GARCILOGA_ASSESSMENT_DEBRIEF===\x221\x22/);
 assert.match(role,/GARCILOGA_ASSESSMENT_DEBRIEF==='1'/);
 assert.match(preview,/GARCILOGA_FARO_INTERNAL_PREVIEW!==\x221\x22/);
 assert.match(read("lib/garciloga4-intensive-draft-policy.ts"),/autoNextStage:false/);
 assert.match(read("lib/garciloga4-intensive-draft-policy.ts"),/certificateIssued:false/);
});

test("documentation explicitly refuses publication without isolated Auth/RLS and individual expert verdicts",()=>{
 const plan=read("docs/operations/drafts/GARCILOGA_CIERRE_FASE0_20261012.md");
 const review=read("docs/academy/garciloga-V01-V09-owner-review-20261012.DRAFT.md");
 for(const token of ["NO","RLS","9/9","MARTES","Stripe Test","Coming soon"]){
    assert.ok(plan.includes(token)||review.includes(token),"missing guard: "+token);
 }
 for(let i=1;i<=9;i++)assert.match(review,new RegExp("## V"+String(i).padStart(2,"0")+" "));
});
