import test from 'node:test';
import assert from 'node:assert/strict';
import {COMPETENCIES} from '../lib/competency-matrix.ts';
import {planAdaptiveAcademy} from '../lib/detroid/adaptive-learning-pipeline.ts';

const AT='2026-10-26T20:00:00.000Z',now=new Date(AT);
const scope={subjectUserId:'u1',organizationId:'org-1',canRecommend:true};
const competencies=Object.keys(COMPETENCIES).map(key=>({
 key,state:key==='diagnosis'?'sufficient':'no_evidence',
 validatedLevel:key==='diagnosis'?3:null,
 independentCaseCount:key==='diagnosis'?3:0,
 requiredLevel:key==='diagnosis'?4:null,
 belowTargetOnReviewedEvidence:key==='diagnosis'?true:null,
 sourceRefs:key==='diagnosis'?['academic-1','academic-2','academic-3']:[],
}));
const item=id=>({id,title:id,source:'role_training',kind:'practice',
  publication:'published',featureEnabled:true,version:1,
  competencies:['diagnosis'],prerequisiteIds:[],availableFrom:null,availableUntil:null,
  access:{subjectUserId:'u1',organizationId:'org-1',
    canView:true,canStart:true,entitlementActive:true,enrollment:'not_required'}});
const event=(id,state)=>({activityId:id,subjectUserId:'u1',organizationId:'org-1',
  publishedVersion:1,revision:1,changedAt:AT,state,canRevise:state==='needs_revision'});
function input(){
 const ids=[...Array.from({length:15},(_,i)=>'a'+String(i).padStart(2,'0')),'z-resume'];
 return {scope,coverage:{contractVersion:1,context:{kind:'organization',id:'org-1'},
   canonicalProfileVersion:1,readAt:AT,competencies},
  catalog:{subjectUserId:'u1',organizationId:'org-1',
   complete:true,checkedAt:AT,revision:'cat-1',
   items:ids.map(item),completedItemIds:[]},
  history:{subjectUserId:'u1',organizationId:'org-1',
   complete:true,checkedAt:AT,revision:'hist-1',
   events:[event('z-resume','started')]},
  goals:[],now};
}
test('D/E integration: previously started activity beyond first ten suggestions is still resumed',()=>{
 const x=planAdaptiveAcademy(input());
 assert.equal(x.nextSteps[0].activityId,'z-resume');
 assert.equal(x.nextSteps[0].action,'resume');
 assert.equal(x.nextSteps.length,3);
 assert.equal(x.nextSteps[0].awardsCompetency,false);
 assert.equal(x.nextSteps[0].enrollsUser,false);
});
test('D/E integration: correction after human review outranks resumed activity',()=>{
 const x=input();
 x.history.events.push(event('a14','needs_revision'));
 const result=planAdaptiveAcademy(x);
 assert.deepEqual(result.nextSteps.slice(0,2).map(s=>[s.activityId,s.action]),
  [['a14','revise'],['z-resume','resume']]);
});
test('D/E integration: activity revoked in catalog is never restored from its started history',()=>{
 const x=input();
 x.catalog.items=x.catalog.items.map(y=>y.id==='z-resume'?
  {...y,access:{...y.access,canStart:false}}:y);
 const result=planAdaptiveAcademy(x);
 assert.equal(result.nextSteps.some(s=>s.activityId==='z-resume'),false);
});
test('D/E integration: different catalog/coverage cut fails before showing learning',()=>{
 const x=input();x.coverage.readAt='2026-10-26T19:59:59.000Z';
 assert.throws(()=>planAdaptiveAcademy(x),/INCONSISTENT_RECOMMENDATION_READ/);
});
test('D/E integration: different history/catalog cut fails before showing learning',()=>{
 const x=input();x.history.checkedAt='2026-10-26T19:59:59.000Z';
 assert.throws(()=>planAdaptiveAcademy(x),/INCONSISTENT_ACADEMIC_READ/);
});

test('D/E: started activity beyond top 50 is preserved while UI remains capped at three',()=>{
 const x=input();
 const ids=Array.from({length:80},(_,i)=>'a'+String(i).padStart(2,'0'));
 x.catalog.items=[...ids.map(item),item('z-resume')];
 const out=planAdaptiveAcademy(x);
 assert.equal(out.nextSteps[0].activityId,'z-resume');
 assert.equal(out.nextSteps[0].action,'resume');
 assert.equal(out.nextSteps.length,3);
 assert.equal(out.nextSteps.every(s=>s.awardsCompetency===false),true);
});
test('D/E: stale noncatalog history cannot exhaust the continuity candidate budget',()=>{
 const x=input();
 const ids=Array.from({length:120},(_,i)=>'old-'+i);
 x.history.events=[...ids.map(id=>event(id,'started')),event('z-resume','started')];
 const out=planAdaptiveAcademy(x);
 assert.equal(out.nextSteps[0].activityId,'z-resume');
 assert.equal(out.nextSteps[0].action,'resume');
});
test('D/E: historical started activity with revoked entitlement remains ineligible',()=>{
 const x=input();
 x.catalog.items=x.catalog.items.map(entry=>entry.id==='z-resume'
   ?{...entry,access:{...entry.access,entitlementActive:false}}:entry);
 const out=planAdaptiveAcademy(x);
 assert.equal(out.nextSteps.some(entry=>entry.activityId==='z-resume'),false);
});
test('D/E: parallel history corrections cannot automatically award competency',()=>{
 const x=input();
 x.history.events.push(event('a14','needs_revision'));
 const out=planAdaptiveAcademy(x);
 assert.equal(out.nextSteps[0].action,'revise');
 assert.equal(out.changesLearningRecords,false);
 assert.equal(out.nextSteps.every(s=>s.awardsCompetency===false
   &&s.approvesReview===false&&s.enrollsUser===false),true);
});

test('D/E: malformed history snapshot fails with domain error instead of raw TypeError',()=>{
 const x=input();x.history.events=null;
 assert.throws(()=>planAdaptiveAcademy(x),/HISTORY_UNAVAILABLE/);
});
test('D/E: malformed catalog inventory fails with domain error instead of raw TypeError',()=>{
 const x=input();x.catalog.items=null;
 assert.throws(()=>planAdaptiveAcademy(x),/INVALID_RECOMMENDATION_INPUT/);
});

test('D/E: a queue of eighty submissions awaiting review cannot conceal new eligible practice',()=>{
 const x=input(),waiting=Array.from({length:80},(_,i)=>'a'+String(i).padStart(2,'0'));
 x.catalog.items=[...waiting.map(item),item('z-open')];
 x.history.events=waiting.map(id=>event(id,'under_review'));
 const out=planAdaptiveAcademy(x);
 assert.equal(out.nextSteps[0].activityId,'z-open');
 assert.equal(out.nextSteps[0].action,'start');
 assert.equal(out.withheldForHumanReview>0,true);
 assert.equal(out.noAuthorizedActivities,false);
 assert.equal(out.nextSteps[0].awardsCompetency,false);
});
test('D/E: corrected latest completion supersedes older started history hint',()=>{
 const x=input();
 x.history.events=[
   {...event('a00','started'),revision:1},
   {...event('a00','completed'),revision:2},
   event('z-resume','started'),
 ];
 const out=planAdaptiveAcademy(x);
 assert.equal(out.nextSteps[0].activityId,'z-resume');
 assert.equal(out.nextSteps.some(s=>s.activityId==='a00'),false);
 assert.equal(out.withheldForCompletion,1);
});
test('D/E: human-review correction without canRevise remains withheld, not a revision offer',()=>{
 const x=input(); x.history.events=[
   {...event('a00','needs_revision'),canRevise:false},
   event('z-resume','started'),
 ];
 const out=planAdaptiveAcademy(x);
 assert.equal(out.nextSteps[0].activityId,'z-resume');
 assert.equal(out.nextSteps.some(s=>s.activityId==='a00'),false);
 assert.equal(out.withheldForHumanReview,1);
});

test('D/E: active learning can resume after canonical target is achieved elsewhere',()=>{
 const x=input();
 x.coverage.competencies=x.coverage.competencies.map(row=>row.key==='diagnosis'
  ?{...row,requiredLevel:3,belowTargetOnReviewedEvidence:false}:row);
 const out=planAdaptiveAcademy(x);
 assert.deepEqual(out.nextSteps.map(step=>[step.activityId,step.action]),
  [['z-resume','resume']]);
 assert.deepEqual(out.nextSteps[0].reasonCodes,['goal_reinforcement']);
 assert.equal(out.nextSteps[0].awardsCompetency,false);
});
