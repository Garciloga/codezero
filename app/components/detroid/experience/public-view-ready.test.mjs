import test from 'node:test';
import assert from 'node:assert/strict';
import {publicExperienceView} from './public-experience.ts';
import {redactCompetencyView,validPublicCompetencySnapshot} from './competency-public.ts';
import {publicEnterpriseView} from './enterprise-public.ts';
import {validEnterpriseSnapshot} from './enterprise-projection.ts';

const at='2026-10-27T14:00:00.000Z';
const personal=()=>({kind:'ready',journey:{
  id:'attempt_1',revision:2,scenario:'scenario_1',version:1,
  company:'Empresa simulada',current:'step_1',finished:false,
  nodes:[{id:'step_1',title:'Evaluación inicial',status:'current',decision:null}],
  edges:[],choices:[{id:'answer_1',label:'Continuar'}],
}});
const row=()=>({
 key:'skill_one',name:'Análisis profesional',validatedLevel:2,
 provisionalLevel:null,evidenceCount:1,independentCaseCount:1,
 coverageState:'sufficient',requiredLevel:2,sourceRefs:['PRIVATE_EVIDENCE_ID'],
 lastReviewedAt:'2026-10-26T14:00:00.000Z',
});
const competencies=(kind='individual',id=null)=>({kind:'ready',
 source:'authorized_canonical_competency_view',
 snapshot:{contractVersion:1,context:{kind,id},
 profileVersion:1,readAt:at,competencies:[row()]},
});
const withheld=(metric)=>({kind:'withheld',metric,reason:'small_group'});
const enterprise=()=>({kind:'ready',source:'authorized_enterprise_aggregate_v1',
 snapshot:{contractVersion:1,organizationId:'org_1',readAt:at,
 privacy:{threshold:5,complementarySuppressionChecked:true},
 metrics:{participation:withheld('participation'),coverage:withheld('coverage')},
 campaigns:[{id:'campaign_1',title:'Campaña aprobada',status:'active',
  scenarioCount:1,participation:withheld('participation')}],
 scenarios:[{id:'scenario_1',title:'Simulación autorizada',version:1,
   state:'published',assignmentCount:3,coverage:withheld('coverage')}]},
});
test('an authorized pending personal journey still renders after status hardening',()=>{
 const v=publicExperienceView(personal());
 assert.equal(v.kind,'ready');
 assert.equal(v.journey.id,'attempt_1');
 assert.equal(v.journey.choices[0].id,'answer_1');
});
test('server-private attributes never cross with a valid personal journey',()=>{
 const v=personal();v.journey.internalOwner='PRIVATE_OWNER';
 v.journey.nodes[0].tenantId='PRIVATE_TENANT';
 const result=publicExperienceView(v);
 assert.equal(result.kind,'ready');
 assert.equal(JSON.stringify(result).includes('PRIVATE_'),false);
});
test('a malformed individual observed-path graph still fails closed',()=>{
 const v=personal();v.journey.current='not_a_real_node';
 assert.deepEqual(publicExperienceView(v),{kind:'denied'});
});
test('a canonical authorized individual competency view remains displayable',()=>{
 const result=redactCompetencyView(competencies());
 assert.equal(result.kind,'ready');
 assert.equal(result.source,'authorized_public_competency_view');
 assert.equal(validPublicCompetencySnapshot(result.snapshot),true);
});
test('evidence source IDs are absent from public competency data',()=>{
 const result=redactCompetencyView(competencies());
 assert.equal(result.kind,'ready');
 assert.equal(JSON.stringify(result).includes('PRIVATE_EVIDENCE_ID'),false);
 assert.equal(Object.hasOwn(result.snapshot.competencies[0],'sourceRefs'),false);
});
test('valid organization-scoped competency snapshots preserve their context',()=>{
 const result=redactCompetencyView(competencies('organization','org_1'));
 assert.equal(result.kind,'ready');
 assert.deepEqual(result.snapshot.context,{kind:'organization',id:'org_1'});
});
test('corrupt competency evidence counters fail closed',()=>{
 const input=competencies();input.snapshot.competencies[0].evidenceCount=3;
 assert.deepEqual(redactCompetencyView(input),{kind:'denied'});
});
test('an authorized enterprise snapshot survives redaction but suppresses small counts',()=>{
 const input=enterprise();assert.equal(validEnterpriseSnapshot(input.snapshot),true);
 const result=publicEnterpriseView(input);
 assert.equal(result.kind,'ready');
 assert.equal(result.snapshot.scenarios[0].assignmentCount,null);
 assert.equal(validEnterpriseSnapshot(result.snapshot),true);
});
test('enterprise output copies only authorized fields without altering the source',()=>{
 const input=enterprise(),old=JSON.stringify(input);
 const result=publicEnterpriseView(input);
 assert.equal(result.kind,'ready');
 assert.equal(JSON.stringify(result).includes('"assignmentCount":3'),false);
 assert.equal(JSON.stringify(input),old);
});
test('malformed corporate privacy threshold never reaches client props',()=>{
 const input=enterprise();input.snapshot.privacy.threshold=4;
 assert.deepEqual(publicEnterpriseView(input),{kind:'denied'});
});
