import test from "node:test";import assert from "node:assert/strict";
import {reflectCompetency,adaptiveScenarioTier,nextSpacedReinforcement} from "../lib/garciloga4-learning-feedback.ts";
const date=(day)=>"2026-10-"+String(day).padStart(2,"0")+"T12:00:00.000Z";
const ev=(id,score,day,extra={})=>({
 evidenceId:id,learnerId:"learner1",competency:"diagnosis",scenarioVersion:"case-v1",
 observedAt:date(day),source:"project",review:"human",rubricScore:score,
 independent:true,criticalError:false,...extra
});
const now=Date.parse("2026-10-20T00:00:00.000Z");
test("one review, self review or auto grade cannot establish a trend or higher difficulty",()=>{
 const history=[ev("one",97,11),ev("self",100,12,{review:"self"}),ev("automatic",100,13,{review:"automated"})];
 const reflection=reflectCompetency("learner1","diagnosis",history,now);
 assert.equal(reflection.result,"insufficient_reviewed_evidence");
 assert.equal(reflection.sampleSize,1);
 assert.equal(adaptiveScenarioTier("learner1","diagnosis",history,now),"guided");
});
test("two separate successful human reviews permit complex variant and spaced followup",()=>{
 const history=[ev("first",80,11),ev("second",96,13)];
 const r=reflectCompetency("learner1","diagnosis",history,now);
 assert.equal(r.result,"improving");
 assert.equal(r.delta,16);
 assert.equal(adaptiveScenarioTier("learner1","diagnosis",history,now),"complex");
 const follow=nextSpacedReinforcement("learner1","diagnosis",history,now);
 assert.equal(follow.intervalDays,3);
 assert.equal(follow.nextReviewAt,date(16));
});
test("severe safety error requires follow-ups but is not permanent stigma",()=>{
 const first=ev("fail",55,11,{criticalError:true});
 const second=ev("corrected1",91,12);
 const third=ev("corrected2",94,13);
 assert.equal(adaptiveScenarioTier("learner1","diagnosis",[first,second],now),"human_review_required");
 assert.equal(reflectCompetency("learner1","diagnosis",[first,second],now).result,"needs_human_review");
 assert.equal(adaptiveScenarioTier("learner1","diagnosis",[first,second,third],now),"complex");
 assert.equal(reflectCompetency("learner1","diagnosis",[first,second,third],now).result,"improving");
});
test("failed independent case schedules a short retry without touching past scores",()=>{
 const history=[ev("high",95,11),ev("low",43,13)];
 const follow=nextSpacedReinforcement("learner1","diagnosis",history,now);
 assert.equal(follow.intervalDays,1);
 assert.equal(follow.nextReviewAt,date(14));
 assert.deepEqual(history.map(x=>x.rubricScore),[95,43]);
});
test("future dates, duplicated records and foreign learners are never counted silently",()=>{
 const items=[ev("first",70,11),ev("future",100,30)];
 assert.equal(reflectCompetency("learner1","diagnosis",items,now).sampleSize,1);
 assert.throws(()=>reflectCompetency("learner1","diagnosis",[items[0],items[0]],now),/DUPLICATE_REVIEWED_EVIDENCE/);
 assert.throws(()=>reflectCompetency("learner1","diagnosis",[ev("foreign",90,11,{learnerId:"other"})],now),/REFLECTION_SCOPE_MISMATCH/);
});
