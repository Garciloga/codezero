import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
test("45 selections are exact and new O options are explicitly labelled, without implicit deployment",()=>{
 const x=read("../docs/roadmap/garciloga4-approved-master-45-20261012.json");
 assert.equal(x.decisions.length,45);
 assert.equal(new Set(x.decisions.map(d=>d.id)).size,45);
 const selected=Object.fromEntries(x.decisions.map(x=>[x.id,x.choice]));
 const exceptions={P03:"B",P05:"B",P10:"B",R01:"C",R07:"B",R10:"C"};
 for(const d of x.decisions){
  assert.equal(d.choice,exceptions[d.id]??"A",d.id);
  assert.equal(d.approved,true);
  assert.equal(d.permission,"draft_and_synthetic_tests_only");
  assert.equal(d.noImplicitPublication,true);
 }
 assert.deepEqual(Object.keys(selected).filter(k=>k.startsWith("P")).length,11);
 assert.deepEqual(Object.keys(selected).filter(k=>k.startsWith("O")).length,12);
 assert.deepEqual(Object.keys(selected).filter(k=>k.startsWith("D")).length,3);
 assert.deepEqual(Object.keys(selected).filter(k=>k.startsWith("R")).length,10);
 assert.deepEqual(Object.keys(selected).filter(k=>k.startsWith("A")).length,9);
 assert.equal(x.preserveDecisionCount,57);
 assert.equal(x.releaseAuthorization,false);
 for(const forbidden of ["no production deploy","no Stripe Live","no paid services"])
  assert.ok(x.noActions.includes(forbidden));
 assert.match(x.note,/new formulations/);
});
test("A01 owner rubric approved; other eight drafts pending, no automatic certification",()=>{
 const x=read("../docs/academy/garciloga4-A01-A09-individual-review.DRAFT.json");
 assert.equal(x.academicItems.length,9);
 assert.equal(x.humanRubricsApproved,1);
 const names=new Set();
 for(const item of x.academicItems){
  assert.ok(!names.has(item.id));names.add(item.id);
  if(item.id==="A01"){
   assert.equal(item.individualRubricApprovedByHuman,true);
   assert.equal(item.humanVerdict,"approved");
   assert.equal(item.reviewedVersion,"proposal_2026_10_12_v1");
   assert.equal(item.reviewedAt,"2026-10-12");
  }else{
   assert.equal(item.individualRubricApprovedByHuman,false);
   assert.equal(item.humanVerdict,"pending");
   assert.equal(item.reviewedAt,null);
  }
  assert.equal(item.publishable,false);
  assert.equal(item.certificateIssuable,false);
  assert.equal(item.comingSoon,true);
  assert.equal(item.reviewProcess.sharedDimensions.length,5);
  assert.equal(item.reviewProcess.sharedDimensions.reduce((n,d)=>n+d.weight,0),100);
  assert.ok(item.reviewProcess.requiredArtifacts.length>=3);
  assert.ok(item.reviewProcess.criticalErrorExamples.length>=2);
  assert.ok(item.reviewProcess.checklists.length>=6);
  assert.equal(item.languages.pt,"hidden_until_review");
  assert.equal(item.languages.fr,"hidden_until_review");
 }
 assert.deepEqual([...names],["A01","A02","A03","A04","A05","A06","A07","A08","A09"]);
});
