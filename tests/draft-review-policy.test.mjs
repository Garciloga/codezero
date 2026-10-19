import test from "node:test";import assert from "node:assert/strict";
import {evaluateDraftReview,draftMinimumScore} from "../lib/draft-review-policy.ts";
const base={traineeId:"learner",reviewerId:"reviewer",level:1,completedPracticeIds:["a","b","c","d","e"],requiredPracticeIds:["a","b","c","d","e"],competencyScores:{accuracy:4,analysis:4,decisions:3,privacy:3,evidence:3},criticalErrors:[],evidenceReferences:["1","2","3","4","5"],observedAt:"2026-10-10T13:00:00.000Z"};
test("stage thresholds increase at higher levels",()=>{assert.equal(draftMinimumScore(1),80);assert.equal(draftMinimumScore(4),85);assert.equal(draftMinimumScore(8),90);assert.equal(draftMinimumScore(12),90);});
test("reviewed evidence meets first-level policy only after human review",()=>{
 assert.equal(evaluateDraftReview(base).readyForHumanReviewedDraftProgress,true);
 for(const update of [{reviewerId:null},{reviewerId:"learner"},{criticalErrors:["data_exposure"]},{completedPracticeIds:["a","b"]},{evidenceReferences:[]},{competencyScores:{accuracy:4,analysis:4,decisions:4,privacy:2,evidence:4}},{observedAt:null}])
  assert.equal(evaluateDraftReview({...base,...update}).readyForHumanReviewedDraftProgress,false,JSON.stringify(update));
 assert.equal(evaluateDraftReview({...base,level:15}).readyForHumanReviewedDraftProgress,false);
 assert.equal(evaluateDraftReview({...base,level:15,competencyScores:{accuracy:4,analysis:4,decisions:4,privacy:3,evidence:4}}).readyForHumanReviewedDraftProgress,true);
});
test("no learner can pass with acknowledgement, duplicate evidence or unverified scores",()=>{
 assert.equal(evaluateDraftReview({...base,completedPracticeIds:["a","b","c","d","d"]}).readyForHumanReviewedDraftProgress,false);
 assert.equal(evaluateDraftReview({...base,evidenceReferences:["same","same","same","same","same"]}).readyForHumanReviewedDraftProgress,false);
 assert.equal(evaluateDraftReview({...base,competencyScores:{accuracy:4}}).readyForHumanReviewedDraftProgress,false);
});

test("every level has a valid monotone threshold and attainable boundary",()=>{
 const thresholds=Array.from({length:15},(_,i)=>draftMinimumScore(i+1));
 assert.deepEqual(thresholds,[80,80,80,85,85,85,85,90,90,90,90,90,90,90,90]);
 for(let level=1;level<=15;level++){
  const target=Math.ceil(draftMinimumScore(level)/5)*5;
  const passPoints=target/5;
  const pass=[3,3,3,3,3];let remaining=passPoints-15;
  for(let i=0;i<5&&remaining>0;i++){const step=Math.min(1,remaining);pass[i]+=step;remaining-=step;}
  const keys=Object.keys(base.competencyScores);
  const passing=Object.fromEntries(keys.map((k,i)=>[k,pass[i]]));
  const accepted=evaluateDraftReview({...base,level,competencyScores:passing});
  assert.equal(accepted.score100,target);
  assert.equal(accepted.minimumAttainableScore100,target);
  assert.equal(accepted.readyForHumanReviewedDraftProgress,true);
 }
});
test("invalid level and malformed rubric cannot authorize progression",()=>{
 for(const level of [0,-1,16,1.5,NaN])assert.throws(()=>draftMinimumScore(level),RangeError);
 for(const competencyScores of [{a:5,b:4,c:4,d:4,e:4},{a:3.5,b:4,c:4,d:4,e:4},{a:NaN,b:4,c:4,d:4,e:4}])
  assert.equal(evaluateDraftReview({...base,competencyScores}).readyForHumanReviewedDraftProgress,false);
 for(const reviewerId of ["",null,"learner"])assert.equal(evaluateDraftReview({...base,reviewerId}).readyForHumanReviewedDraftProgress,false);
});

test("D01: thresholds match five-integer-scores rubric and reject below-boundary grades",()=>{
 const keys=Object.keys(base.competencyScores);
 const grades=[{level:3,min:80,below:[3,3,3,3,0],at:[4,3,3,3,3]},
 {level:4,min:85,below:[4,3,3,3,3],at:[4,4,3,3,3]},
 {level:8,min:90,below:[4,4,3,3,3],at:[4,4,4,3,3]},
 {level:15,min:90,below:[4,4,3,3,3],at:[4,4,4,3,3]}];
 for(const {level,min,below,at} of grades){
  assert.equal(draftMinimumScore(level),min);
  const score=(values)=>Object.fromEntries(keys.map((k,i)=>[k,values[i]]));
  assert.equal(evaluateDraftReview({...base,level,competencyScores:score(below)}).readyForHumanReviewedDraftProgress,false);
  const passed=evaluateDraftReview({...base,level,competencyScores:score(at)});
  assert.equal(passed.readyForHumanReviewedDraftProgress,true);
  assert.equal(passed.score100,min);
 }
});

test("D01: academic curriculum, practice pack and reviewer policy agree at all 15 levels",async()=>{
 const {readFileSync}=await import("node:fs");
 const curriculum=JSON.parse(readFileSync(new URL("../docs/curriculum-drafts/2026-10/grc-advanced.json",import.meta.url),"utf8"));
 const pack=JSON.parse(readFileSync(new URL("../docs/curriculum-drafts/2026-10/practice-packs/grc-advanced.json",import.meta.url),"utf8"));
 assert.equal(curriculum.status,"draft");assert.equal(pack.status,"draft");
 assert.equal(curriculum.levels.length,15);assert.equal(pack.levels.length,15);
 for(let index=0;index<15;index++){
  const level=index+1,required=draftMinimumScore(level);
  assert.equal(curriculum.levels[index].number,level);
  assert.equal(pack.levels[index].number,level);
  assert.equal(curriculum.levels[index].assessment.passingPoints,required);
  assert.equal(pack.levels[index].finalLevelAssessment.minimumScore100,required);
 }
 assert.deepEqual(pack.gradingPolicy.stageThresholdsByLevel,{"1-3":80,"4-7":85,"8-11":90,"12-15":90});
 assert.equal(pack.gradingPolicy.humanFinalApproval,true);
});
