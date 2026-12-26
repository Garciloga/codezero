import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root="docs/curriculum-drafts/2026-10/practice-packs";
const originalNames=["grc-advanced","red-flags","cross-sell","upsell","retention","onboarding-30-60-90","ai-at-work","professional-languages","candidate-assessment","metrics-lab","employability","manager-toolkit"];
const additionalNames=["qbr-executive","forecast-pipeline","discovery-objections","difficult-conversations","incident-crisis","professional-writing","industry-cases"];
const names=[...originalNames,...additionalNames];
assert.deepEqual(fs.readdirSync(root).filter(name=>name.endsWith(".json")).sort(),names.map(name=>name+".json").sort(),"Nineteen authored draft programs tracked");
const seen=new Set();
let totalUnits=0,totalPractices=0,totalLevels=0,originalUnits=0,originalPractices=0;
for(const name of names){
 const course=JSON.parse(fs.readFileSync(path.join(root,name+".json"),"utf8"));
 assert.equal(course.status,"draft",name+" not approved for publication");
 assert.equal(course.language,"es",name+" original text");
 if(course.publicationGate!==undefined)assert.equal(course.publicationGate.enabled,false,name+" authoring does not activate publication");
 assert.equal(course.gradingPolicy?.submissionAloneNeverUnlocks,true,name+" no superficial unlocking");
 assert.equal(course.gradingPolicy?.criticalErrorsAllowed,0,name+" no critical errors");
 assert.ok(course.gradingPolicy?.humanFinalApproval||course.gradingPolicy?.manualApproval,name+" reviewer required");
 const levels=course.levels??[];
 const units=levels.flatMap(level=>level.units??[]);
 assert.ok(levels.length>=5,name+" authored stages exist");
 assert.equal(units.length,course.unitsCount,name+" stored units count");
 assert.equal(units.length*5,course.practicesCount,name+" five practices per unit");
 assert.deepEqual(levels.map(level=>level.number),levels.map((_,i)=>i+1),name+" stage numbering");
 for(const unit of units){
   assert.equal(unit.publication?.enabled,false,name+" unit authoring remains inactive");
   assert.ok(unit.title?.length>=6,name+" named unit");
   assert.ok(unit.reading?.principle?.length>=200,name+" substantial context");
   assert.ok(unit.reading?.workedCase?.length>=200,name+" worked case");
   assert.equal(unit.practices?.length,5,name+" five distinct exercises");
   assert.equal(new Set(unit.practices.map(x=>x.type)).size,5,name+" five formats");
   for(const exercise of unit.practices){
     assert.ok(!seen.has(exercise.id),exercise.id+" unique exercise");
     seen.add(exercise.id);
     assert.equal(exercise.requiresHumanReview,true,exercise.id+" reviewed");
     assert.equal(exercise.allowCompletionByAcknowledgement,false,exercise.id+" no mere acknowledgement");
   }
 }
 if(originalNames.includes(name)){originalUnits+=units.length;originalPractices+=course.practicesCount;}
 totalUnits+=units.length;
 totalPractices+=course.practicesCount;
 totalLevels+=levels.length;
}
assert.equal(originalUnits,246);
assert.equal(originalPractices,1230);
assert.equal(totalUnits,351);
assert.equal(totalPractices,1755);
assert.equal(seen.size,1755);
const editorial=fs.readFileSync("lib/draft-expanded-curriculum.ts","utf8");
const topics=editorial.match(/export const FIFTEEN_LEVEL_TOPICS=([\s\S]*?)\} as const;/)?.[1]??"";
for(const name of originalNames){
 const topic=topics.match(new RegExp('"'+name+'": "([^"]+)"'));
 assert.ok(topic,name+" included in expanded map");
 assert.equal(topic[1].split(";").length,15,name+" proposed stages");
}
const help=fs.readFileSync("lib/company-help-content.ts","utf8");
// Since #718 the company guide describes published courses only: draft programs must not come back to it.
assert.ok(!/\bmodules:\[|Borrador · no disponible/.test(help),"Draft programs stay out of the public company guide");
assert.ok(help.includes("no activa borradores"),"Guide states that assigning never activates drafts");
assert.ok((help.match(/\{q:/g)??[]).length>=13,"Enterprise manual FAQs preserved");
const guide=fs.readFileSync("app/guides/companies/page.tsx","utf8");
assert.ok(!guide.includes("h.modules"),"Draft programs are not rendered in the public guide");
assert.ok(guide.includes("h.assignmentSteps.map"),"Published course assignment is documented");
assert.ok(guide.includes("h.steps.map"),"Illustrated guide preserved");
const roadmap=fs.readFileSync("lib/product-roadmap.ts","utf8");
for(const key of ["android_app","ios_app","team_course_assignment"]){
 assert.ok(roadmap.includes("key: '"+key+"'"),key+" visible in future roadmap");
}
const policy=fs.readFileSync("lib/draft-course-assignment-policy.ts","utf8");
assert.ok(policy.includes("workspaceSandboxEnabled(env)"),"Assignments confined to isolated sandbox");
assert.ok(policy.includes('CODEZERO_DRAFT_COURSE_ASSIGNMENTS==="1"'),"Explicit opt-in flag");
const home=fs.readFileSync("app/(public)/page.tsx","utf8");
assert.equal([...home.matchAll(/<Link\b(?![^>]*\bprefetch=\{false\})[^>]*>/g)].length,0,"Public marketing routes disable nonessential RSC prefetch");
const publicLink=fs.readFileSync("app/components/public-link.tsx","utf8");
assert.ok(publicLink.includes("prefetch={false}"),"Public links never prefetch on viewport entry");
for(const route of ["/login","/checkout","/dashboard","/role-training","/diagnostico"])assert.ok(!publicLink.includes('"'+route+'"'),route+" is never intent-prefetched");
console.log("Draft integrity PASS",JSON.stringify({programs:names.length,authoredStages:totalLevels,units:totalUnits,practices:totalPractices,originalPrograms:originalNames.length,originalUnits,additionalPrograms:additionalNames.length,editorialStages:15,publicRelease:false}));
