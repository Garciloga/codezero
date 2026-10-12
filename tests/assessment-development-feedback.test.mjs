import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  startAdvanced,advancedOptions,applyAdvancedDecision,
  advancedSummary,ADVANCED_STAGES
} from "../lib/advanced-assessment.ts";
import {buildDevelopmentFeedback,DEVELOPMENT_FEEDBACK_VERSION}
 from "../lib/assessment-development-feedback.ts";
import {feedbackCopyFor} from "../lib/localization/assessment-development-feedback.ts";

const reason="Esta justificación se basa en un caso ficticio con criterios verificables y alternativas comprobables.";
function run(prefer="best"){
 let state=startAdvanced();
 for(let i=0;i<ADVANCED_STAGES.length;i++){
  const options=advancedOptions(state);
  const selection=prefer==="worst"
   ? options.find(x=>x.critical)??options.at(-1)
   : options[0];
  assert.ok(selection);
  state=applyAdvancedDecision(state,{choice:selection.id,facts:reason,tradeoff:reason,verification:reason});
 }
 return state;
}
test("report cannot be generated for an unfinished assessment or malformed stage",()=>{
 assert.throws(()=>buildDevelopmentFeedback(startAdvanced()),/COMPLETION/);
 const completed=run();
 assert.throws(()=>buildDevelopmentFeedback({...completed,events:completed.events.map((x,i)=>i===1?{...x,stage:12}:x)}),/EVIDENCE/);
});
test("strong signals cite their decision stages but never claim verified competence or hiring fit",()=>{
 const state=run();
 const before=advancedSummary(state);
 const result=buildDevelopmentFeedback(state);
 assert.equal(result.version,DEVELOPMENT_FEEDBACK_VERSION);
 assert.equal(result.observations,8);
 assert.equal(result.source,"simulated_decisions");
 assert.equal(result.preliminary,true);
 assert.equal(result.reviewedByHuman,false);
 assert.ok(result.strengths.some(s=>s.key==="data"));
 assert.ok(result.unknown.some(s=>s.key==="diagnosis"&&s.observations<2));
 assert.ok(result.pathways.every(p=>p.basedOn.every(k=>result.strengths.some(s=>s.key===k))));
 assert.ok(result.supports.some(s=>s.action==="more_evidence"));
 assert.deepEqual(advancedSummary(state),before,"feedback never changes grades or qualification");
 assert.doesNotMatch(JSON.stringify(result),/empleabilidad|contrataci[oó]n|personality|probability|user_id|customer_email|Esta justificaci[oó]n/i);
});
test("critical decisions lead to humane support, not denial or automatic low job fit",()=>{
 const state=run("worst"),result=buildDevelopmentFeedback(state);
 assert.ok(advancedSummary(state).critical>=1);
 assert.equal(result.followUp,"guided_review");
 assert.ok(result.moments.some(x=>x.reason==="critical"));
 assert.ok(result.growth.length>=1);
 assert.ok(result.supports.some(x=>x.action==="human_feedback"));
 assert.equal(result.reviewedByHuman,false);
 assert.ok(result.pathways.length<=3);
 assert.ok(result.moments.length<=4);
});
test("supported locales have the complete narrative contract, no silent Spanish fallback for known locale",()=>{
 const es=feedbackCopyFor("es");
 for(const locale of ["en","pt","fr"]){
  const copy=feedbackCopyFor(locale);
  assert.deepEqual(Object.keys(copy).sort(),Object.keys(es).sort(),locale);
  assert.ok(Object.values(copy).every(x=>typeof x==="string"&&x.trim().length>=3));
  assert.notEqual(copy.heading,es.heading);
 }
});
test("final feedback is server gated and never affects intermediate assessment steps",()=>{
 const route=readFileSync(new URL("../app/api/decisions/step/route.ts",import.meta.url),"utf8");
 assert.match(route,/complete\?\{summary:advancedSummary\(state\)/);
 assert.match(route,/process\.env\.GARCILOGA_ASSESSMENT_FEEDBACK==="1"/);
 assert.match(route,/developmentFeedback:buildDevelopmentFeedback\(state\)/);
 assert.doesNotMatch(route,/update\(|insert\(|stripe|subscriptions|certificate|grant_course_access/);
});
