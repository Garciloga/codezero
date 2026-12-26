import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildEnterpriseImpactPaths,impactTraceExplanation} from '../lib/enterprise-impact-paths.ts';

const at='2026-11-04T07:00:00Z';
const node=(id,source,kind='operation')=>({id,source,kind,title:id,date:null,detail:''});
const nodes=[
  node('plan:a','learning_development_plans','plan'),
  node('checkin:1','suite_growth_checkins'),
  node('skill:planning','competency_catalog','skill'),
  node('evidence:1','learning_evidence_history','review'),
  node('project:x','suite_enterprise_projects'),
  node('project-event:10','suite_enterprise_project_events','outcome'),
  node('mentor-pair:1','mentoring_pairs'),
  node('mentor-session:1','suite_mentoring_sessions'),
  node('campaign:1','suite_training_campaigns'),
  node('campaign-result:1','suite_training_campaign_results'),
  node('prisma:1','prisma_consented_attempt','prisma'),
  node('prisma:2','prisma_consented_attempt','prisma'),
];
const links=[
  {from:'plan:a',to:'checkin:1',kind:'plan_checkin'},
  {from:'plan:a',to:'skill:planning',kind:'declared_goal'},
  {from:'evidence:1',to:'skill:planning',kind:'reviewed_competency'},
  {from:'project:x',to:'project-event:10',kind:'project_event'},
  {from:'mentor-pair:1',to:'mentor-session:1',kind:'mentoring_session'},
  {from:'campaign:1',to:'campaign-result:1',kind:'campaign_delivery'},
  {from:'prisma:1',to:'prisma:2',kind:'prisma_carry'},
  {from:'prisma:1',to:'prisma:2',kind:'prisma_sequence'},
];
const atlas=(overrides={})=>({
  nodes,links,asOf:at,
  sources:{plans:'ready',evidence:'ready',prisma:'available'},
  operational:{checkins:'ready',meetings:'ready',projects:'ready',projectEvents:'ready'},
  continuity:{mentoring:'ready',mentoringSessions:'ready',campaigns:'ready',campaignResults:'ready'},
  truncated:{plans:false,evidence:false,prisma:false,operations:false,continuity:false},
  ...overrides,
});
test('follow only explicit verified references from plan to check-in, never coincident competencies',()=>{
  const result=buildEnterpriseImpactPaths(atlas(),'plan:a');
  assert.equal(result.verifiedReferences,4);
  assert.equal(result.prismaCarries,1);
  assert.equal(result.auditedProcessResults,1);
  assert.equal(result.focalId,'plan:a');
  assert.deepEqual(result.traces.map(p=>p.nodeIds),[['plan:a','checkin:1']]);
  assert.equal(result.traces[0].traceClass,'registered_reference');
  assert.equal(result.traces[0].kinds[0],'plan_checkin');
  assert.equal(result.incomplete,false);
});
test('backward tracing from an audited outcome shows its exact parent project',()=>{
  const result=buildEnterpriseImpactPaths(atlas(),'project-event:10');
  assert.deepEqual(result.traces.map(p=>p.nodeIds),[['project:x','project-event:10']]);
  assert.equal(result.traces[0].direction,'towards');
  assert.match(impactTraceExplanation('project_event'),/project_id/);
});
test('consented PRISMA cause stays within PRISMA replay, without inferred workplace impact',()=>{
  const result=buildEnterpriseImpactPaths(atlas(),'prisma:1');
  assert.deepEqual(result.traces.map(p=>p.nodeIds),[['prisma:1','prisma:2']]);
  assert.equal(result.traces[0].traceClass,'prisma_replay');
  assert.ok(!JSON.stringify(result.traces).includes('project:x'));
});
test('mentor and campaign routes document FK lineage, not individual job performance',()=>{
  const mentoring=buildEnterpriseImpactPaths(atlas(),'mentor-pair:1');
  const campaign=buildEnterpriseImpactPaths(atlas(),'campaign-result:1');
  assert.deepEqual(mentoring.traces[0].nodeIds,['mentor-pair:1','mentor-session:1']);
  assert.deepEqual(campaign.traces[0].nodeIds,['campaign:1','campaign-result:1']);
  assert.match(impactTraceExplanation('campaign_delivery'),/procesamiento/i);
});
test('reject missing, private, disconnected, self, duplicate and spoofed cross-source edges',()=>{
  const bad=[
    {from:'plan:a',to:'campaign-result:1',kind:'plan_checkin'},
    {from:'prisma:1',to:'project-event:10',kind:'prisma_carry'},
    {from:'mentor-pair:1',to:'project:x',kind:'mentoring_session'},
    {from:'prisma:1',to:'prisma:1',kind:'prisma_carry'},
    {from:'plan:a',to:'not-authorized',kind:'plan_checkin'},
    {from:'not-authorized',to:'checkin:1',kind:'plan_checkin'},
    {from:'skill:planning',to:'project:x',kind:'claimed_workplace_impact'},
    links[0],
  ];
  const result=buildEnterpriseImpactPaths(atlas({links:[...links,...bad]}),'plan:a');
  assert.equal(result.verifiedReferences,4);
  assert.equal(result.prismaCarries,1);
  assert.deepEqual(result.traces.map(p=>p.nodeIds),[['plan:a','checkin:1']]);
  assert.equal(buildEnterpriseImpactPaths(atlas(),'not-authorized').focalId,null);
});
test('cycle-safe, deterministic chains with no cross-category hop and bounded depth',()=>{
  const moreNodes=[
    node('c:1','suite_growth_checkins'),
    node('c:2','suite_growth_checkins'),
    node('c:3','suite_growth_checkins'),
  ];
  const moreLinks=[
    {from:'checkin:1',to:'c:1',kind:'plan_checkin'},
    {from:'c:1',to:'c:2',kind:'plan_checkin'},
    {from:'c:2',to:'c:3',kind:'plan_checkin'},
    {from:'c:3',to:'checkin:1',kind:'plan_checkin'},
  ];
  // Such edges are invalid because the origin must be a plan.
  const result=buildEnterpriseImpactPaths(atlas({nodes:[...nodes,...moreNodes],links:[...links,...moreLinks]}),'plan:a');
  assert.deepEqual(result.traces.map(p=>p.nodeIds),[['plan:a','checkin:1']]);
  const reversed=buildEnterpriseImpactPaths(atlas({links:[...links].reverse()}),'plan:a');
  assert.deepEqual(reversed.traces,result.traces);
});
test('source failures, restricted campaigns and view truncation are explicit, never inferred zero',()=>{
  const i=buildEnterpriseImpactPaths(atlas({
    continuity:{mentoring:'unavailable',mentoringSessions:'ready',campaigns:'restricted',campaignResults:'restricted'},
    truncated:{plans:false,evidence:true,prisma:false},
  }),'campaign:1');
  assert.equal(i.incomplete,true);
  assert.ok(i.missingSources.includes('Mentorías'));
  assert.ok(i.missingSources.includes('Campañas'));
  assert.equal(i.cutoff,at);
  const empty=buildEnterpriseImpactPaths(atlas({nodes:[],links:[]}),null);
  assert.equal(empty.traces.length,0);
  assert.equal(empty.verifiedReferences,0);
  assert.equal(empty.focalId,null);
});
test('UI is client-only visualization of authorized server data and interactive controls are real',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const component=read('app/components/enterprise/enterprise-impact-paths.tsx');
  const parent=read('app/components/enterprise/enterprise-provenance-graph.tsx');
  const css=read('app/components/enterprise/enterprise-impact-paths.module.css');
  assert.match(component,/buildEnterpriseImpactPaths\(atlas,focalId\)/);
  assert.match(component,/onChange=\{e=>onSelectNode\(e\.target\.value\)\}/);
  assert.match(component,/onClick=\{\(\)=>onSelectNode\(id\)\}/);
  assert.match(component,/Documentado no significa causado/);
  assert.match(component,/Solo intentos compartidos/);
  assert.doesNotMatch(component,/fetch\s*\(|createAdminSupabase|serviceRole|localStorage|sessionStorage/);
  assert.match(parent,/EnterpriseImpactPaths atlas=\{atlas\}/);
  assert.match(parent,/setFilter\('all'\);setSelectedId\(id\)/);
  assert.match(css,/var\(--text\)/);
  assert.match(css,/@media\(max-width:560px\)/);
});
