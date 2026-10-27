import test from 'node:test';
import assert from 'node:assert/strict';
import {gateExperienceViews} from './integration-gates.ts';
import {validCanonicalCompetencySnapshot} from './competency-projection.ts';
import {validComparison} from './comparison-projection.ts';
import {validEnterpriseSnapshot} from './enterprise-projection.ts';

const date='2026-10-27T08:00:00.000Z';
const hidden=(metric,reason='small_group')=>({kind:'withheld',metric,reason});
const competency=(kind='individual',org=null)=>({
  contractVersion:1,context:kind==='individual'?{kind:'individual',id:null}:{kind:'organization',id:org},
  profileVersion:null,readAt:date,competencies:[],
});
const enterprise=(organizationId='org-one')=>({
  contractVersion:1,organizationId,readAt:date,
  privacy:{threshold:5,complementarySuppressionChecked:true},
  metrics:{participation:hidden('participation'),coverage:hidden('coverage','complementary')},
  campaigns:[],scenarios:[],
});
const pair=()=>({
  schemaVersion:1,kind:'saved_attempt_comparison_presentation',scenario:'first',version:1,
  left:{id:'a',revision:3},right:{id:'b',revision:8},
  basis:'same_scenario_version',causalBasis:'scenario_rule_replay',
  outcomesAreSimulated:true,confidenceIsSelfReported:true,
  requiresReview:true,grantsIndependentEvidence:false,reasonTextIncluded:false,
  summary:{sharedNodes:0,leftOnlyNodes:0,rightOnlyNodes:0,
    changedChoices:0,changedReasons:0,changedAssistance:0},
  nodes:[],metrics:[],
  assistance:{left:{guided:0,independent:0},right:{guided:0,independent:0}},
});
const candidates=()=>({
  experience:{kind:'ready',journey:{id:'active',revision:4}},
  competencies:{kind:'ready',source:'authorized_canonical_competency_view',snapshot:competency()},
  comparison:{kind:'ready',source:'authorized_personal_comparison',comparison:pair()},
  enterprise:{kind:'ready',source:'authorized_enterprise_aggregate_v1',snapshot:enterprise()},
});
const individual=()=>({kind:'ready',scope:{kind:'individual',attempt:{id:'active',revision:4},
  comparisonPair:{left:{id:'a',revision:3},right:{id:'b',revision:8}}}});
const corporate=(org='org-one')=>({kind:'ready',scope:{kind:'organization',organizationId:org}});

test('real validators accept authorized-shaped projections without server I/O',()=>{
  assert.ok(validCanonicalCompetencySnapshot(competency()));
  assert.ok(validComparison(pair()));
  assert.ok(validEnterpriseSnapshot(enterprise()));
});
test('personal scope passes only matching personal context and both revisions',()=>{
  const result=gateExperienceViews(individual(),candidates());
  assert.deepEqual([result.experience.kind,result.competencies.kind,result.comparison.kind,result.enterprise.kind],
    ['ready','ready','ready','denied']);
});
test('reusing prior personal projection with changed selected attempt is denied',()=>{
  const lease=individual();lease.scope.attempt.revision++;
  const result=gateExperienceViews(lease,candidates());
  assert.equal(result.experience.kind,'denied');
  assert.equal(result.comparison.kind,'ready');
});
test('changing just one selected comparison revision blocks both projections',()=>{
  const lease=individual();lease.scope.comparisonPair.right.revision++;
  const result=gateExperienceViews(lease,candidates());
  assert.equal(result.comparison.kind,'denied');
  assert.equal(result.experience.kind,'ready');
});
test('switching from personal to corporate removes both personal snapshots',()=>{
  const views=candidates();views.competencies.snapshot=competency('organization','org-one');
  const result=gateExperienceViews(corporate(),views);
  assert.deepEqual([result.experience.kind,result.competencies.kind,result.comparison.kind,result.enterprise.kind],
    ['denied','ready','denied','ready']);
});
test('changing corporate organization invalidates both corporate projections',()=>{
  const views=candidates();views.competencies.snapshot=competency('organization','org-one');
  const result=gateExperienceViews(corporate('org-two'),views);
  assert.equal(result.enterprise.kind,'denied');
  assert.equal(result.competencies.kind,'denied');
});
test('explicit deny removes all payloads before browser serialization',()=>{
  const result=gateExperienceViews({kind:'denied'},candidates());
  for(const value of Object.values(result)){
    assert.equal(value.kind,'denied');assert.equal(Object.hasOwn(value,'snapshot'),false);
    assert.equal(Object.hasOwn(value,'comparison'),false);assert.equal(Object.hasOwn(value,'journey'),false);
  }
});
test('unreliable corporate metrics and identifiers are not forwarded to UI',()=>{
  const views=candidates();views.enterprise.snapshot.campaigns=[
    {id:'s1',title:'Unsafe',status:'active',scenarioCount:null,
      participation:{kind:'published',metric:'participation',numerator:3,denominator:4,population:4,privacyChecked:true}}
  ];
  assert.equal(gateExperienceViews(corporate(),views).enterprise.kind,'denied');
});
test('unreviewed competencies fail the real validator and the display gate',()=>{
  const views=candidates();views.competencies.snapshot.competencies=[
    {key:'data',name:'Datos',validatedLevel:0,provisionalLevel:2,requiredLevel:null,
      evidenceCount:0,independentCaseCount:0,coverageState:'insufficient',
      sourceRefs:[],lastReviewedAt:null}
  ];
  assert.equal(gateExperienceViews(individual(),views).competencies.kind,'denied');
});
test('false comparison flags cannot cross the gate',()=>{
  const views=candidates();views.comparison.comparison.nodes=[
    {node:'one',title:'One',presence:'both',
      left:{sequence:1,choice:'x',label:'X',confidenceDeclared:60,assistance:'independent'},
      right:{sequence:1,choice:'y',label:'Y',confidenceDeclared:60,assistance:'independent'},
      differences:{choiceChanged:false,assistanceChanged:false,reasonChanged:false,
        confidenceDelta:0,sequenceDelta:0},
      consequences:{left:null,right:null}}
  ];
  assert.equal(gateExperienceViews(individual(),views).comparison.kind,'denied');
});
test('no candidate objects are mutated by a successful or revoked gate',()=>{
  const views=candidates(),before=JSON.stringify(views);
  gateExperienceViews(individual(),views);
  gateExperienceViews({kind:'loading'},views);
  assert.equal(JSON.stringify(views),before);
});
