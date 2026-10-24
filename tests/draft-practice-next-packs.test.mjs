import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const base="docs/curriculum-drafts/2026-10/practice-packs/";
const next=["qbr-executive","forecast-pipeline","discovery-objections","difficult-conversations","incident-crisis","professional-writing","industry-cases"];
const modes=["evidence-audit","quantitative-reasoning","decision-simulation","professional-deliverable","adversarial-defense"];
test("seven pending courses have substantive draft practice packs that stay unpublished",()=>{
 const ids=new Set();let units=0;
 for(const name of next){
  const pack=JSON.parse(fs.readFileSync(base+name+".json","utf8"));
  assert.equal(pack.status,"draft",name);
  assert.equal(pack.publicationGate.enabled,false,name);
  assert.equal(pack.gradingPolicy.criticalErrorsAllowed,0);
  assert.equal(pack.gradingPolicy.submissionAloneNeverUnlocks,true);
  assert.deepEqual(pack.localeStates,{es:"es",en:"beta-pending",pt:"beta-pending",fr:"beta-pending"});
  assert.equal(pack.levels.length,5,name);
  for(const level of pack.levels){
   assert.equal(level.units.length,3);
   assert.equal(level.continuity.mustShowVersionHistory,true);
   for(const unit of level.units){
    units++;assert.ok(!ids.has(unit.id),"duplicate "+unit.id);ids.add(unit.id);
    const r=unit.reading;
    assert.ok(r.principle.length>200&&r.workedCase.length>400&&r.quantitativeReasoning.length>230&&r.procedure.length>500&&r.misconception.length>150,unit.id);
    assert.deepEqual(unit.practices.map(p=>p.type),modes,unit.id);
    for(const p of unit.practices){
     assert.ok(p.task.length>180,p.id);assert.ok(p.required.length>=5);
     assert.equal(p.requiresHumanReview,true);assert.equal(p.allowCompletionByAcknowledgement,false);
    }
    assert.equal(unit.instructor.rubric.reduce((a,r)=>a+r.weight,0),100);
    assert.ok(Number.isFinite(unit.practiceDataset.expected));
    assert.equal(unit.practiceDataset.expected,unit.instructor.expectedValue);
    assert.equal(unit.publication.enabled,false);
   }
  }
  assert.equal(pack.unitsCount,15);assert.equal(pack.practicesCount,75);
 }
 assert.equal(units,105);
});
test("no practice pack ships unresolved template placeholders",()=>{
 for(const file of fs.readdirSync(base).filter(f=>f.endsWith(".json"))){
  const raw=fs.readFileSync(base+file,"utf8");
  assert.ok(!raw.includes("undefined"),file+" contains 'undefined'");
  assert.ok(!raw.includes("[object Object]"),file);
 }
});
test("new packs are registered only in the owner-only server registry",()=>{
 const src=fs.readFileSync("lib/draft-practice-packs.ts","utf8");
 for(const name of next)assert.ok(src.includes("practice-packs/"+name+".json"),name);
 for(const path of ["app/(public)/programas/page.tsx","lib/product-roadmap.ts","lib/position-curriculum.ts"]){
  if(fs.existsSync(path))assert.ok(!fs.readFileSync(path,"utf8").includes("draft-practice-packs"),path);
 }
});
