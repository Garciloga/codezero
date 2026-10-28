import test from 'node:test';
import assert from 'node:assert/strict';
import {selectAdaptiveAcademyNext} from '../lib/detroid/adaptive-academy.ts';

const TIME='2026-10-26T20:00:00.000Z';
const now=new Date(TIME);
const scope={subjectUserId:'u1',organizationId:'org-a',canRecommend:true};
const access={subjectUserId:'u1',organizationId:'org-a',canView:true,canStart:true,
  entitlementActive:true,enrollment:'not_required'};
const item=(id,patch={})=>({id,source:'role_training',kind:'practice',version:1,title:'Práctica '+id,
  competencies:['planning'],prerequisiteIds:[],publication:'published',featureEnabled:true,
  availableFrom:null,availableUntil:null,access:{...access},...patch});
const rec=(i,patch={})=>({activityId:i.id,activityKind:i.kind,activitySource:i.source,
  publishedVersion:i.version,title:i.title,competencies:['planning'],reasonCodes:['selected_goal'],
  evidenceRefs:[],explanation:{evidenceStatus:'no_evidence',objectiveTarget:3,documentedGap:null},
  provenance:{catalogRevision:'catalog-r1',catalogCheckedAt:TIME,coverageReadAt:TIME},
  requiresUserAction:true,assignsActivity:false,enrollsUser:false,awardsCompetency:false,...patch});
const event=(id,patch={})=>({activityId:id,publishedVersion:1,subjectUserId:'u1',
  organizationId:'org-a',revision:1,changedAt:TIME,state:'started',canRevise:false,...patch});
function fixture(items=[item('a')],patch={}) {
  return {scope:{...scope},
    catalog:{subjectUserId:'u1',organizationId:'org-a',revision:'catalog-r1',checkedAt:TIME,
      complete:true,items,completedItemIds:[]},
    recommendations:items.map(i=>rec(i)),
    history:{subjectUserId:'u1',organizationId:'org-a',revision:'history-r1',checkedAt:TIME,
      complete:true,events:[]},now,maxNext:3,...patch};
}
const plan=(i)=>selectAdaptiveAcademyNext(i);

test('E1: untouched authorized practice is a suggested start, never enrollment',()=>{
  const p=plan(fixture());
  assert.equal(p.nextSteps.length,1);
  assert.equal(p.nextSteps[0].action,'start');
  assert.equal(p.nextSteps[0].activityId,'a');
  assert.equal(p.nextSteps[0].publishedVersion,1);
  assert.equal(p.nextSteps[0].explanation.documentedGap,null);
  assert.equal(p.nextSteps[0].provenance.historyRevision,'history-r1');
  for(const key of ['assignsActivity','enrollsUser','awardsCompetency','approvesReview'])
    assert.equal(p.nextSteps[0][key],false);
  assert.equal(p.changesLearningRecords,false);
  assert.equal(p.evaluationType,'learning_navigation_only');
});
test('E2: previously started activity is resumed instead of duplicated',()=>{
  const f=fixture();f.history.events=[event('a')];
  const result=plan(f);
  assert.equal(result.nextSteps[0].action,'resume');
  assert.equal(result.nextSteps[0].provenance.lastActivityRevision,1);
});
test('E3: human-corrected submission may be revised only with live authorization',()=>{
  const f=fixture();f.history.events=[event('a',{state:'needs_revision',canRevise:true})];
  assert.equal(plan(f).nextSteps[0].action,'revise');
  f.history.events=[event('a',{state:'needs_revision',canRevise:false})];
  const denied=plan(f);
  assert.equal(denied.nextSteps.length,0);
  assert.equal(denied.withheldForHumanReview,1);
});
test('E4: submitted and under-review activities wait for humans without extra attempts',()=>{
  for(const state of ['submitted','under_review']){
    const f=fixture();f.history.events=[event('a',{state})];
    const result=plan(f);
    assert.equal(result.withheldForHumanReview,1);
    assert.deepEqual(result.nextSteps,[]);
    assert.equal(result.noAuthorizedActivities,false);
    assert.equal(result.noActionableActivities,true);
  }
});
test('E5: completed/reviewed activity is not proposed and does not certify anything',()=>{
  for(const state of ['completed','reviewed']){
    const f=fixture();f.history.events=[event('a',{state})];
    const result=plan(f);
    assert.equal(result.withheldForCompletion,1);
    assert.deepEqual(result.nextSteps,[]);
    assert.equal(result.evaluationType,'learning_navigation_only');
  }
});
test('E6: completed item in canonical catalog is withheld regardless of academic history',()=>{
  const f=fixture();f.catalog.completedItemIds=['a'];
  assert.deepEqual(plan(f).nextSteps,[]);
  assert.equal(plan(f).withheldForCompletion,1);
});
test('E7: revoked visibility, start or license, disabled feature and draft all hide options',()=>{
  const original=item('a');
  const variants=[
    {...original,access:{...access,canView:false}},
    {...original,access:{...access,canStart:false}},
    {...original,access:{...access,entitlementActive:false}},
    {...original,featureEnabled:false},{...original,publication:'draft'},
    {...original,publication:'archived'}];
  for(const candidate of variants){
    const f=fixture([candidate]);
    assert.deepEqual(plan(f).nextSteps,[]);
    assert.equal(plan(f).noAuthorizedActivities,true);
  }
});
test('E8: course requires explicit enrollment eligibility',()=>{
  const course=item('course-1',{kind:'course',source:'published_course',
    access:{...access,enrollment:'denied'}});
  assert.deepEqual(plan(fixture([course])).nextSteps,[]);
  const f=fixture([{...course,access:{...access,enrollment:'eligible'}}]);
  assert.equal(plan(f).nextSteps[0].action,'start');
  f.catalog.items=[{...course,access:{...access,enrollment:'not_required'}}];
  assert.deepEqual(plan(f).nextSteps,[]);
});
test('E9: blocked prerequisite cannot be bypassed, even when recommendation is stale',()=>{
  const intro=item('intro',{publication:'archived'});
  const adv=item('advanced',{prerequisiteIds:['intro']});
  const f=fixture([intro,adv]);
  assert.equal(plan(f).nextSteps.some(s=>s.activityId==='advanced'),false);
  f.catalog.completedItemIds=['intro'];
  assert.equal(plan(f).nextSteps.some(s=>s.activityId==='advanced'),true);
  f.catalog.items=[adv];f.recommendations=[rec(adv)];
  assert.equal(plan(f).nextSteps.length,0);
});
test('E10: choice ordering prefers authorized revision, resume, then next new practice',()=>{
  const items=[item('start'),item('resume'),item('revise')];
  const f=fixture(items);f.history.events=[
    event('resume',{state:'started'}),event('revise',{state:'needs_revision',canRevise:true})];
  assert.deepEqual(plan(f).nextSteps.map(s=>[s.activityId,s.action]),
    [['revise','revise'],['resume','resume'],['start','start']]);
  assert.deepEqual(plan({...f,maxNext:2}).nextSteps.map(s=>s.activityId),['revise','resume']);
});
test('E11: human correction with larger revision supersedes older review',()=>{
  const f=fixture();f.history.events=[
    event('a',{revision:2,state:'needs_revision',canRevise:true}),
    event('a',{revision:1,state:'under_review'})];
  assert.equal(plan(f).nextSteps[0].action,'revise');
  f.history.events=[...f.history.events,event('a',{revision:3,state:'under_review'})];
  assert.deepEqual(plan(f).nextSteps,[]);
  assert.equal(plan(f).withheldForHumanReview,1);
});
test('E12: conflicting same revision fails closed instead of arbitrarily selecting a state',()=>{
  const f=fixture();f.history.events=[
    event('a',{revision:1,state:'started'}),
    event('a',{revision:1,state:'reviewed'})];
  assert.throws(()=>plan(f),/CONFLICTING_ACADEMIC_REVISION/);
});
test('E13: different published versions require explicit reconciliation before continuing',()=>{
  const f=fixture();f.history.events=[event('a',{publishedVersion:2})];
  assert.throws(()=>plan(f),/INCOMPATIBLE_ACTIVITY_VERSION/);
});
test('E14: foreign-user or cross-company history and catalog are rejected',()=>{
  const f=fixture();
  assert.throws(()=>plan({...f,scope:{...scope,canRecommend:false}}),/FORBIDDEN/);
  assert.throws(()=>plan({...f,history:{...f.history,organizationId:'org-b'}}),/HISTORY_UNAVAILABLE/);
  assert.throws(()=>plan({...f,catalog:{...f.catalog,subjectUserId:'u2'}}),/CATALOG_UNAVAILABLE/);
  assert.throws(()=>plan({...f,history:{...f.history,events:[event('a',{subjectUserId:'u2'})]}}),/FORBIDDEN/);
  assert.throws(()=>plan({...f,history:{...f.history,events:[event('a',{organizationId:null})]}}),/FORBIDDEN/);
});
test('E15: stale history, catalog and recommendation provenance cannot build steps',()=>{
  const f=fixture();
  assert.throws(()=>plan({...f,history:{...f.history,checkedAt:'2026-10-26T19:55:00.000Z'}}),/HISTORY_UNAVAILABLE/);
  assert.throws(()=>plan({...f,catalog:{...f.catalog,checkedAt:'2026-10-26T19:55:00.000Z'}}),/CATALOG_UNAVAILABLE/);
  assert.throws(()=>plan({...f,recommendations:[rec(f.catalog.items[0],{
    provenance:{catalogRevision:'other',catalogCheckedAt:TIME,coverageReadAt:TIME}})]}),/STALE_RECOMMENDATIONS/);
});
test('E16: a removed or updated catalog item blocks stale recommendations',()=>{
  const f=fixture();
  assert.throws(()=>plan({...f,catalog:{...f.catalog,items:[]}}),/STALE_RECOMMENDATIONS/);
  assert.throws(()=>plan({...f,catalog:{...f.catalog,items:[item('a',{version:2})]}}),/STALE_RECOMMENDATIONS/);
});
test('E17: future academic observations and invalid states fail closed',()=>{
  const f=fixture();
  f.history.events=[event('a',{changedAt:'2027-01-01T00:00:00.000Z'})];
  assert.throws(()=>plan(f),/INVALID_ACADEMIC_HISTORY/);
  f.history.events=[event('a',{state:'inferred_productivity'})];
  assert.throws(()=>plan(f),/INVALID_ACADEMIC_HISTORY/);
});
test('E18: authorized empty catalog and empty proposal return only navigation metadata',()=>{
  const result=plan(fixture([], {recommendations:[]}));
  assert.deepEqual(result.nextSteps,[]);
  assert.equal(result.noAuthorizedActivities,true);
  assert.equal(result.withheldForHumanReview,0);
});
test('E19: duplicate recommendation cannot inflate available activity slots',()=>{
  const f=fixture();f.recommendations=[f.recommendations[0],f.recommendations[0]];
  assert.throws(()=>plan(f),/INVALID_RECOMMENDATIONS/);
});
test('E20: unknown historic activities do not leak their contents or create suggestions',()=>{
  const f=fixture();f.history.events=[event('archived-personal-task',{state:'completed'})];
  assert.deepEqual(plan(f).nextSteps.map(s=>s.activityId),['a']);
  assert.equal(JSON.stringify(plan(f)).includes('archived-personal-task'),false);
});
test('E21: withdrawn record may restart only if catalog still grants permission',()=>{
  const f=fixture();f.history.events=[event('a',{state:'withdrawn'})];
  assert.equal(plan(f).nextSteps[0].action,'start');
  f.catalog.items=[item('a',{access:{...access,canStart:false}})];
  assert.equal(plan(f).nextSteps.length,0);
});

test('E22: pending review is distinct from absent catalog availability',()=>{
 const f=fixture([item('a')]);
 f.history.events=[event('a',{state:'under_review'})];
 const result=plan(f);
 assert.equal(result.noAuthorizedActivities,false);
 assert.equal(result.noActionableActivities,true);
 assert.equal(result.withheldForHumanReview,1);
});

test('E23: event newer than the complete history read is rejected',()=>{
 const f=fixture();
 f.history.checkedAt='2026-10-26T19:59:30.000Z';
 f.catalog.checkedAt=f.history.checkedAt;
 f.recommendations[0].provenance={...f.recommendations[0].provenance,
  catalogCheckedAt:f.history.checkedAt,coverageReadAt:f.history.checkedAt};
 f.history.events=[event('a',{changedAt:TIME})];
 assert.throws(()=>plan(f),/INVALID_ACADEMIC_HISTORY/);
});

test('E24: academy refuses mixing history and catalog across different read clocks',()=>{
 const f=fixture();
 f.history.checkedAt='2026-10-26T19:59:30.000Z';
 assert.throws(()=>plan(f),/INCONSISTENT_ACADEMIC_READ/);
});
test('E25: stale canonical coverage provenance cannot accompany current catalog',()=>{
 const f=fixture();
 f.recommendations[0].provenance.coverageReadAt='2026-10-26T19:59:59.000Z';
 assert.throws(()=>plan(f),/STALE_RECOMMENDATIONS/);
});
test('E26: malformed recommendation provenance is rejected with stable error',()=>{
 const f=fixture();
 f.recommendations[0].provenance=null;
 assert.throws(()=>plan(f),/STALE_RECOMMENDATIONS/);
});
test('E27: missing catalog item is rejected with stable error',()=>{
 const f=fixture();
 f.catalog.items=[null];
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
});

test('E28: malformed academic catalog fields fail closed before eligibility checks',()=>{
 const f=fixture();f.catalog.items=[item('a',{access:null})];
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
 f.catalog.items=[item('a',{competencies:null})];
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
 f.catalog.items=[item('a',{prerequisiteIds:null})];
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
});
test('E29: malformed recommendation explanation fails closed without a raw exception',()=>{
 const f=fixture();f.recommendations=[rec(item('a'),{explanation:null})];
 assert.throws(()=>plan(f),/STALE_RECOMMENDATIONS/);
});

test('E30: conflicting old revision cannot hide behind a newer valid revision',()=>{
 const f=fixture();
 f.history.events=[
  event('a',{revision:3,state:'under_review'}),
  event('a',{revision:1,state:'started'}),
  event('a',{revision:1,state:'completed'}),
 ];
 assert.throws(()=>plan(f),/CONFLICTING_ACADEMIC_REVISION/);
});
test('E31: a higher revision cannot predate a lower revision',()=>{
 const f=fixture();
 f.history.events=[
  event('a',{revision:2,state:'needs_revision',canRevise:true,
    changedAt:'2026-10-26T19:59:00.000Z'}),
  event('a',{revision:1,state:'under_review',
    changedAt:'2026-10-26T20:00:00.000Z'}),
 ];
 assert.throws(()=>plan(f),/INCONSISTENT_ACADEMIC_CHRONOLOGY/);
});
test('E32: shuffled but chronologically valid corrections are deterministic',()=>{
 const f=fixture();
 const records=[
  event('a',{revision:1,state:'started',changedAt:'2026-10-26T19:58:00.000Z'}),
  event('a',{revision:2,state:'under_review',changedAt:'2026-10-26T19:59:00.000Z'}),
  event('a',{revision:3,state:'needs_revision',canRevise:true,changedAt:TIME}),
 ];
 f.history.events=records;
 const first=plan(f);
 f.history.events=[...records].reverse();
 const second=plan(f);
 assert.deepEqual(first,second);
 assert.equal(first.nextSteps[0].action,'revise');
});

test('E33: a forged reason code cannot appear in the adaptive plan',()=>{
 const f=fixture();
 f.recommendations=[rec(item('a'),{reasonCodes:['validated_employee_skill']})];
 assert.throws(()=>plan(f),/STALE_RECOMMENDATIONS/);
});
test('E34: absent evidence cannot claim a human-reviewed gap',()=>{
 const f=fixture();
 f.recommendations=[rec(item('a'),{explanation:{
   evidenceStatus:'no_evidence',objectiveTarget:3,documentedGap:true,
 }})];
 assert.throws(()=>plan(f),/STALE_RECOMMENDATIONS/);
});
test('E35: duplicate source references and invalid target levels are not exported',()=>{
 const f=fixture();
 f.recommendations=[rec(item('a'),{evidenceRefs:['source-1','source-1']})];
 assert.throws(()=>plan(f),/STALE_RECOMMENDATIONS/);
 f.recommendations=[rec(item('a'),{explanation:{
   evidenceStatus:'sufficient',objectiveTarget:9,documentedGap:false,
 }})];
 assert.throws(()=>plan(f),/STALE_RECOMMENDATIONS/);
});

test('E36: direct selector refuses a fictional competency in current catalog',()=>{
 const invented=item('a',{competencies:['fabricated_certification']});
 const f=fixture([invented]);
 f.recommendations=[rec(invented,{competencies:['fabricated_certification']})];
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
});
test('E37: direct selector refuses fictional competencies within otherwise valid proposals',()=>{
 const f=fixture();
 f.recommendations=[rec(item('a'),{competencies:['fabricated_certification']})];
 assert.throws(()=>plan(f),/STALE_RECOMMENDATIONS/);
});
test('E38: completed IDs cannot be numeric, duplicated or silently coerced',()=>{
 const f=fixture();
 f.catalog.completedItemIds=[123];
 assert.throws(()=>plan(f),/INVALID_COMPLETION_SNAPSHOT/);
 f.catalog.completedItemIds=['a','a'];
 assert.throws(()=>plan(f),/INVALID_COMPLETION_SNAPSHOT/);
});
test('E39: malformed and self-referencing prerequisites cannot enter the selector',()=>{
 const f=fixture();
 f.catalog.items=[item('a',{prerequisiteIds:[123]})];
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
 f.catalog.items=[item('a',{prerequisiteIds:['a']})];
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
});
test('E40: IDs of published learning activities cannot contain unsafe path segments',()=>{
 const f=fixture();
 f.catalog.items=[item('../foreign-context')];
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
});

test('E41: truthy strings are not live start, visibility or entitlement permissions',()=>{
 for (const key of ['canView','canStart','entitlementActive']) {
   const f=fixture([item('a',{access:{...access,[key]:'true'}})]);
   assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
 }
});
test('E42: invalid source-kind pairing and string feature flags are rejected',()=>{
 const f=fixture([item('a',{kind:'scenario',source:'published_course'})]);
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
 f.catalog.items=[item('a',{featureEnabled:'true'})];
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
});
test('E43: direct academic catalog access cannot mix subjects or organizations',()=>{
 const f=fixture();
 f.catalog.items=[item('a',{access:{...access,organizationId:'org-b'}})];
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
 f.catalog.items=[item('a',{access:{...access,organizationId:'org-a',subjectUserId:'other'}})];
 assert.throws(()=>plan(f),/INVALID_CATALOG_SNAPSHOT/);
});

test('E: navigation authorization refuses truthy nonboolean values',()=>{
 const f=fixture();
 assert.throws(()=>plan({...f,scope:{...f.scope,canRecommend:'true'}}),/FORBIDDEN/);
 assert.throws(()=>plan({...f,scope:{...f.scope,canRecommend:1}}),/FORBIDDEN/);
});
test('E: recommendation may only demand an explicit true user-action marker',()=>{
 const f=fixture();
 f.recommendations=[rec(item('a'),{requiresUserAction:'true'})];
 assert.throws(()=>plan(f),/STALE_RECOMMENDATIONS/);
});

test('E: history rejects revisions one microsecond beyond authorized read',()=>{
 const f=fixture();
 f.history.events=[event('a',{changedAt:'2026-10-26T20:00:00.000001Z'})];
 assert.throws(()=>plan(f),/INVALID_ACADEMIC_HISTORY/);
});
test('E: microsecond correction chronology cannot move backwards within one millisecond',()=>{
 const f=fixture();
 f.history.events=[
   event('a',{revision:1,changedAt:'2026-10-26T19:59:59.123900Z'}),
   event('a',{revision:2,changedAt:'2026-10-26T19:59:59.123100Z',state:'under_review'}),
 ];
 assert.throws(()=>plan(f),/INCONSISTENT_ACADEMIC_CHRONOLOGY/);
 f.history.events[1].changedAt='2026-10-26T19:59:59.123901Z';
 assert.equal(plan(f).nextSteps.length,0);
});
