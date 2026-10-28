import test from 'node:test';
import assert from 'node:assert/strict';
import {COMPETENCIES} from '../lib/competency-matrix.ts';
import {simulateCompetencyDevelopment} from '../lib/detroid/competency-twin.ts';
const AT='2026-10-27T05:00:00.000Z',NOW=new Date(AT),KEYS=Object.keys(COMPETENCIES);
const viewer={actorUserId:'u1',subjectUserId:'u1',organizationId:'org-a',
  canInspectOwnDevelopment:true};
const row=(key)=>({key,name:COMPETENCIES[key],canonicalValidatedLevel:key==='diagnosis'?3:null,
  requiredLevel:key==='diagnosis'?4:null,independentCaseCount:key==='diagnosis'?3:0,
  lastReviewedAt:key==='diagnosis'?'2026-10-27T04:59:00.000Z':null,
  canonicalEvidence:key==='diagnosis'?[{evidenceId:'e1'},{evidenceId:'e2'},{evidenceId:'e3'}]:[],
  detroid:{pendingReview:key==='planning'?1:0,contributesToValidatedLevel:false}});
const step=(id,competencies=['planning'],patch={})=>({
  activityId:id,publishedVersion:1,kind:'practice',source:'role_training',
  title:'Private course',competencies,action:'start',reasonCodes:['explore_without_evidence'],
  evidenceRefs:[],explanation:{evidenceStatus:'no_evidence',objectiveTarget:null,documentedGap:null},
  provenance:{catalogRevision:'cat1',catalogCheckedAt:AT,coverageReadAt:AT,
    historyRevision:'hist1',historyCheckedAt:AT,lastActivityRevision:null},
  requiresUserAction:true,assignsActivity:false,enrollsUser:false,
  awardsCompetency:false,approvesReview:false,...patch});
function fixture(){
  return {viewer:{...viewer},passport:{contractVersion:1,visibility:'owner_private',
    shareable:false,subjectUserId:'u1',organizationId:'org-a',generatedFrom:AT,
    profileVersion:1,competencies:KEYS.map(row),changesAcademicEvidence:false,
    certificationsChanged:false},
    academy:{contractVersion:1,changesLearningRecords:false,
      evaluationType:'learning_navigation_only',scope:{subjectUserId:'u1',organizationId:'org-a'},
      generatedAt:AT,nextSteps:[step('plan-1'),step('plan-2',['diagnosis','planning']),
        step('plan-3',['data'],{action:'resume'})]},
    scenarios:[{id:'baseline',activityIds:[]},
      {id:'route-a',activityIds:['plan-1','plan-3']}],now:NOW};
}
const run=(changes={})=>simulateCompetencyDevelopment({...fixture(),...changes});
test('G1: hypothetical development only, no future skill or employee measurement',()=>{
 const out=run();
 assert.equal(out.kind,'competency_development_what_if');
 assert.equal(out.audience,'owner_private');
 assert.equal(out.shareable,false);
 assert.equal(out.measuredPerformance,false);
 assert.equal(out.personnelDecisionAllowed,false);
 assert.equal(out.changesLearningRecords,false);
 assert.equal(out.certificationsChanged,false);
 assert.equal(out.uncertainty,'future_skill_not_estimable');
 for(const scenario of out.scenarios)for(const item of scenario.rows){
   assert.equal(item.futureValidatedLevel,null);
   assert.equal(item.futureResult,'unknown_requires_review');
 }
});
test('G2: baseline levels and case counts are canonical, not inferred from Detroid',()=>{
 const x=run();
 const d=x.baseline.find(r=>r.key==='diagnosis');
 assert.equal(d.validatedLevel,3);
 assert.equal(d.independentCases,3);
 assert.equal(d.requiredLevel,4);
 assert.equal(d.measuredGap,true);
 assert.equal(d.minimumCaseCountShortfall,0);
 assert.equal(x.baseline.find(r=>r.key==='planning').validatedLevel,null);
 assert.equal(x.baseline.find(r=>r.key==='planning').measuredGap,null);
 assert.equal(x.baseline.find(r=>r.key==='planning').minimumCaseCountShortfall,3);
 assert.equal(x.baseline.find(r=>r.key==='planning').detroidPendingReviewCount,1);
});
test('G3: route comparison changes opportunity coverage but not baseline proficiency',()=>{
 const out=run(),base=out.scenarios.find(r=>r.id==='baseline'),
   route=out.scenarios.find(r=>r.id==='route-a');
 assert.equal(base.addressedCompetencies,0);
 assert.equal(route.addressedCompetencies,2);
 assert.equal(route.denominatorCanonicalCompetencies,10);
 assert.equal(route.newlyAddressedRelativeToNoPlan,2);
 assert.deepEqual(route.actions.map(a=>a.activityId),['plan-1','plan-3']);
 assert.equal(route.rows.find(r=>r.key==='planning').targetedByCandidateActions,1);
 assert.equal(route.rows.find(r=>r.key==='data').targetedByCandidateActions,1);
 assert.equal(route.rows.find(r=>r.key==='diagnosis').baselineValidatedLevel,3);
});
test('G4: overlapping activities never increase number of different skills addressed',()=>{
 const f=fixture();f.scenarios=[{id:'both',activityIds:['plan-1','plan-2']}];
 const s=simulateCompetencyDevelopment(f).scenarios[0];
 assert.equal(s.addressedCompetencies,2);
 assert.equal(s.rows.find(r=>r.key==='planning').targetedByCandidateActions,2);
 assert.equal(s.rows.find(r=>r.key==='diagnosis').targetedByCandidateActions,1);
 assert.equal(s.rows.find(r=>r.key==='planning').futureValidatedLevel,null);
});
test('G5: suggested practice never adds independent cases, even when repeated',()=>{
 const f=fixture();f.scenarios=[{id:'repeat',activityIds:['plan-1','plan-2']}];
 const out=simulateCompetencyDevelopment(f);
 assert.equal(out.baseline.find(r=>r.key==='planning').independentCases,0);
 assert.equal(out.baseline.find(r=>r.key==='planning').minimumCaseCountShortfall,3);
});
test('G6: no available academy activities still permits honest baseline only',()=>{
 const f=fixture();f.academy.nextSteps=[];
 f.scenarios=[{id:'empty',activityIds:[]}];
 const s=simulateCompetencyDevelopment(f);
 assert.equal(s.scenarios[0].addressedCompetencies,0);
 assert.equal(s.baseline.length,10);
});
test('G7: cannot inject unpublished, forbidden or omitted activity IDs',()=>{
 const f=fixture();f.academy.nextSteps=[step('plan-1')];
 f.scenarios=[{id:'forged',activityIds:['plan-3']}];
 assert.throws(()=>simulateCompetencyDevelopment(f),/UNAUTHORIZED_TWIN_SCENARIO/);
});
test('G8: duplicate activity selections and scenario identifiers are forbidden',()=>{
 const f=fixture();f.scenarios=[{id:'repeat',activityIds:['plan-1','plan-1']}];
 assert.throws(()=>simulateCompetencyDevelopment(f),/UNAUTHORIZED_TWIN_SCENARIO/);
 f.scenarios=[{id:'x',activityIds:[]},{id:'x',activityIds:['plan-1']}];
 assert.throws(()=>simulateCompetencyDevelopment(f),/UNAUTHORIZED_TWIN_SCENARIO/);
});
test('G9: conflicting or unknown competency keys are rejected',()=>{
 const f=fixture();f.academy.nextSteps=[step('plan-1',['planning','planning'])];
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_ACADEMY_STEP/);
 f.academy.nextSteps=[step('plan-1',['hiring_outcome'])];
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_ACADEMY_STEP/);
});
test('G10: foreign actor or revoked permissions cannot inspect twin',()=>{
 const f=fixture();f.viewer.actorUserId='boss';
 assert.throws(()=>simulateCompetencyDevelopment(f),/FORBIDDEN/);
 f.viewer.actorUserId='u1';f.viewer.canInspectOwnDevelopment=false;
 assert.throws(()=>simulateCompetencyDevelopment(f),/FORBIDDEN/);
});
test('G11: cross-organization or cross-user baseline and academy cannot be mixed',()=>{
 const f=fixture();f.passport.organizationId='org-b';
 assert.throws(()=>simulateCompetencyDevelopment(f),/PASSPORT_UNAVAILABLE/);
 f.passport.organizationId='org-a';f.academy.scope.subjectUserId='u2';
 assert.throws(()=>simulateCompetencyDevelopment(f),/ACADEMY_UNAVAILABLE/);
});
test('G12: stale passport, future or expired academy data fail closed',()=>{
 const f=fixture();f.passport.generatedFrom='2026-10-27T04:50:00.000Z';
 assert.throws(()=>simulateCompetencyDevelopment(f),/PASSPORT_UNAVAILABLE/);
 f.passport.generatedFrom=AT;f.academy.generatedAt='2026-10-27T04:50:00.000Z';
 assert.throws(()=>simulateCompetencyDevelopment(f),/ACADEMY_UNAVAILABLE/);
 f.academy.generatedAt='2027-01-01T00:00:00.000Z';
 assert.throws(()=>simulateCompetencyDevelopment(f),/ACADEMY_UNAVAILABLE/);
});
test('G13: cannot reuse academy generated before a newer passport revision',()=>{
 const f=fixture();
 f.passport.generatedFrom=AT;f.academy.generatedAt='2026-10-27T04:59:59.000Z';
 assert.throws(()=>simulateCompetencyDevelopment(f),/ACADEMY_UNAVAILABLE/);
});
test('G14: invalid evidence coverage and missing canonical competency fail closed',()=>{
 const f=fixture();f.passport.competencies=f.passport.competencies.slice(1);
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_TWIN_INPUT/);
 f.passport.competencies=KEYS.map(row);
 f.passport.competencies[0]={...f.passport.competencies[0],independentCaseCount:-1};
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_TWIN_BASELINE/);
});
test('G15: attempted manipulated academy step granting scores is rejected',()=>{
 const f=fixture();f.academy.nextSteps=[step('plan-1',['planning'],{awardsCompetency:true})];
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_ACADEMY_STEP/);
 f.academy.nextSteps=[step('plan-1',['planning'],{enrollsUser:true})];
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_ACADEMY_STEP/);
});
test('G16: stale academic provenance is rejected even if step is still listed',()=>{
 const f=fixture();f.academy.nextSteps=[step('plan-1',['planning'],{
  provenance:{catalogCheckedAt:'2026-10-27T04:50:00.000Z',historyCheckedAt:AT,
   coverageReadAt:AT}})];
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_ACADEMY_STEP/);
});
test('G17: comparison order is deterministic without changing input data',()=>{
 const a=fixture(),b=fixture();
 b.scenarios=[...a.scenarios].reverse();
 b.scenarios[0]={...b.scenarios[0],activityIds:[...b.scenarios[0].activityIds].reverse()};
 assert.deepEqual(simulateCompetencyDevelopment(a),simulateCompetencyDevelopment(b));
});
test('G18: private narrative text from Detroid or academic feedback is not exported',()=>{
 const f=fixture();
 f.passport.competencies[0].secretFeedback='NOT_FOR_EMPLOYERS';
 f.academy.nextSteps[0].secretDecisionJustification='CONFIDENTIAL_ATTEMPT';
 const out=simulateCompetencyDevelopment(f),serialized=JSON.stringify(out);
 assert.equal(serialized.includes('NOT_FOR_EMPLOYERS'),false);
 assert.equal(serialized.includes('CONFIDENTIAL_ATTEMPT'),false);
 assert.equal(serialized.includes('Private course'),false);
});
test('G19: scenario capacity and unknown target levels remain separate measures',()=>{
 const s=run().scenarios.find(r=>r.id==='route-a');
 assert.equal(s.forecastsPerformance,false);
 assert.equal(s.forecastsMastery,false);
 assert.equal(s.assignsActivities,false);
 assert.equal(s.enrollsUsers,false);
 assert.equal(s.awardsCompetencies,false);
 assert.equal(s.rows.every(r=>r.futureValidatedLevel===null),true);
});
test('G20: invalid clock, too many scenarios and nonexistent path fail closed',()=>{
 const f=fixture();
 assert.throws(()=>simulateCompetencyDevelopment({...f,now:new Date('invalid')}),/INVALID_TWIN_TIME/);
 f.scenarios=[1,2,3,4,5].map(n=>({id:'plan-'+n,activityIds:[]}));
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_TWIN_INPUT/);
 f.scenarios=[{id:'bad',activityIds:['never-authorized']}];
 assert.throws(()=>simulateCompetencyDevelopment(f),/UNAUTHORIZED_TWIN_SCENARIO/);
});

test('G21: personal twin refuses mixed-time academic and passport evidence',()=>{
 const f=fixture();f.academy.nextSteps[0].provenance={
   ...f.academy.nextSteps[0].provenance,
   coverageReadAt:'2026-10-27T04:59:59.000Z'};
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_ACADEMY_STEP/);
});
test('G22: personal twin refuses forged catalog and history read barriers',()=>{
 const f=fixture();
 f.academy.nextSteps[0].provenance={
   ...f.academy.nextSteps[0].provenance,
   historyCheckedAt:'2026-10-27T04:59:59.000Z'};
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_ACADEMY_STEP/);
});

test('G23: a provisional level 2 does not constitute an independently reviewed gap',()=>{
 const f=fixture();
 const row=f.passport.competencies.find(r=>r.key==='diagnosis');
 row.canonicalValidatedLevel=2;
 row.independentCaseCount=3;
 row.requiredLevel=4;
 const twin=simulateCompetencyDevelopment(f);
 const baseline=twin.baseline.find(r=>r.key==='diagnosis');
 assert.equal(baseline.validatedLevel,2);
 assert.equal(baseline.measuredGap,null);
 assert.equal(baseline.minimumCaseCountShortfall,0);
 assert.equal(twin.measuredPerformance,false);
});
test('G24: independent case count cannot exceed canonical passport evidence references',()=>{
 const f=fixture(),row=f.passport.competencies.find(r=>r.key==='planning');
 row.independentCaseCount=2;
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_TWIN_BASELINE/);
});
test('G25: duplicate and blank passport evidence identifiers cannot inflate the twin',()=>{
 const f=fixture(),row=f.passport.competencies.find(r=>r.key==='diagnosis');
 row.canonicalEvidence=[{evidenceId:'same'},{evidenceId:'same'},{evidenceId:'unique'}];
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_TWIN_BASELINE/);
 row.canonicalEvidence=[{evidenceId:'e1'},{evidenceId:' '},{evidenceId:'e3'}];
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_TWIN_BASELINE/);
});

test('G26: private what-if scope rejects coerced permission and forged action flags',()=>{
 const f=fixture();
 f.viewer.canInspectOwnDevelopment='true';
 assert.throws(()=>simulateCompetencyDevelopment(f),/FORBIDDEN/);
 f.viewer.canInspectOwnDevelopment=true;
 f.academy.nextSteps[0].requiresUserAction='true';
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_ACADEMY_STEP/);
});
test('G27: canonical level three requires documented human review before measuring a gap',()=>{
 const f=fixture(),row=f.passport.competencies.find(x=>x.key==='diagnosis');
 row.lastReviewedAt=null;
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_TWIN_BASELINE/);
 row.lastReviewedAt='2027-01-01T00:00:00.000Z';
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_TWIN_BASELINE/);
 row.lastReviewedAt='2026-10-27T04:59:00.000Z';row.independentCaseCount=2;
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_TWIN_BASELINE/);
});

test('G28: human-reviewed achievement cannot be later than passport by one microsecond',()=>{
 const f=fixture();
 f.passport.competencies.find(row=>row.key==='diagnosis').lastReviewedAt=
  '2026-10-27T05:00:00.000001Z';
 assert.throws(()=>simulateCompetencyDevelopment(f),/INVALID_TWIN_BASELINE/);
});
