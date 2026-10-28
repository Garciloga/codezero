import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';

import {replay,validateScenario,learnerView} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';
import {DETROID_BATCH_01_SCENARIOS,DETROID_BATCH_02_SCENARIOS,DETROID_BATCH_03_SCENARIOS,DETROID_BATCH_04_SCENARIOS,DETROID_BATCH_05_SCENARIOS,DETROID_BATCH_06_SCENARIOS,DETROID_BATCH_07_SCENARIOS,DETROID_BATCH_08_SCENARIOS,DETROID_CHAPTER_INVENTORY} from '../lib/detroid/scenarios/index.ts';
import {analyzeObservedConsequences} from '../lib/detroid/causal-analysis.ts';
import {mayUseLaboratory} from '../lib/detroid/enterprise/access.ts';
import {canonicalCompetencyView} from '../lib/detroid/competency-view.ts';
import {diagnoseCompetencyCoverage} from '../lib/detroid/competency-coverage.ts';
import {summarizeJourney,verifiedStageProgress} from '../app/components/detroid/experience/contracts.ts';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const command=(node,choice)=>({
 node,choice,requestId:'choice-'+node,reason:'Comparé evidencias, impactos y alternativas de esta decisión.',
 confidence:65,assistance:'independent',
});
function forEveryPath(scenario,assertPath){
 function walk(commands){
  const state=replay(scenario,commands);
  if(state.finished){assertPath(commands,state);return 1;}
  const node=scenario.nodes.find(n=>n.id===state.node);
  assert.ok(node && !node.terminal);
  return node.choices.reduce((total,choice)=>total+walk([...commands,command(node.id,choice.id)]),0);
 }
 return walk([]);
}

test('integration: chapter candidates use the existing engine, with 37896 complete scenario paths',()=>{
 assert.equal(DETROID_BATCH_01_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_02_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_03_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_04_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_05_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_06_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_07_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_08_SCENARIOS.length,2);
 const expected=[132,192,216,396,408,360,396,1008,896,960,848,1872,1416,2136,3024,1128,2928,1464,2640,1284,8544,1392,4256];
 [...DETROID_BATCH_01_SCENARIOS,...DETROID_BATCH_02_SCENARIOS,...DETROID_BATCH_03_SCENARIOS,...DETROID_BATCH_04_SCENARIOS,...DETROID_BATCH_05_SCENARIOS,...DETROID_BATCH_06_SCENARIOS,...DETROID_BATCH_07_SCENARIOS,...DETROID_BATCH_08_SCENARIOS].forEach((scenario,index)=>{
  assert.doesNotThrow(()=>validateScenario(scenario));
  const completed=forEveryPath(scenario,(commands,state)=>{
   assert.equal(state.pending.length,0);
   assert.equal(state.finished,true);
   const causal=analyzeObservedConsequences(scenario,commands);
   assert.deepEqual(causal.finalMetrics,state.metrics);
   assert.equal(causal.grantsIndependentEvidence,false);
   assert.equal(causal.steps.length,state.events.length);
   assert.ok(causal.observations.every(row=>row.verification==='scenario_rule_replay'));
   const learner=learnerView(scenario,commands);
   assert.equal(learner.finished,true);
   assert.equal(Object.hasOwn(learner,'pending'),false);
   assert.equal(Object.hasOwn(learner,'editorial'),false);
  });
  assert.equal(completed,expected[index]);
 });
});
test('integration: chapter inventory must never report unreleased cases as active',()=>{
 assert.equal(DETROID_CHAPTER_INVENTORY.length,24);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(row=>row.state==='active_sandbox').length,1);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(row=>row.state==='candidate_unwired').length,23);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(row=>row.state==='editorial_only').length,0);
 assert.equal(DETROID_CHAPTER_INVENTORY[0].scenarioId,FIRST_CHAPTER.id);
});
test('integration: the current server registry must remain restricted to the existing sandbox scenario',async()=>{
 const server=await readFile(resolve(ROOT,'lib/detroid/server.ts'),'utf8');
 assert.match(server,/personalChapterEntitled\(identity,id,version\)\?runtimeChapter\(id,version\):null/);
 for(const forbidden of ['CHAPTER_02','CHAPTER_03','CHAPTER_04','CHAPTER_05','CHAPTER_06','CHAPTER_07','CHAPTER_08','CHAPTER_09','CHAPTER_10','CHAPTER_11','CHAPTER_12','CHAPTER_13','CHAPTER_14','CHAPTER_15','CHAPTER_16','CHAPTER_17','CHAPTER_18','CHAPTER_19','CHAPTER_20','CHAPTER_21','CHAPTER_22','CHAPTER_23','CHAPTER_24','DETROID_BATCH_01_SCENARIOS','DETROID_BATCH_02_SCENARIOS','DETROID_BATCH_03_SCENARIOS','DETROID_BATCH_04_SCENARIOS','DETROID_BATCH_05_SCENARIOS','DETROID_BATCH_06_SCENARIOS','DETROID_BATCH_07_SCENARIOS','DETROID_BATCH_08_SCENARIOS','scenarios/index','enterprise/access','experience-center']){
  assert.equal(server.includes(forbidden),false,forbidden+' cannot be activated by a staged integration');
 }
});
test('integration: corporate permission snapshots fail closed for cross-tenant and revoked memberships',()=>{
 const snapshot={
  profile:{id:'member',status:'active'},organization:{id:'tenant-a',active:true},
  membership:{userId:'member',organizationId:'tenant-a',role:'manager',active:true},
  laboratoryGrants:[{organizationId:'tenant-a',userId:'member',permission:'read',teamId:'team-a',active:true}],
 };
 assert.equal(mayUseLaboratory(snapshot,'member',{organizationId:'tenant-a',teamId:'team-a'},'read'),true);
 assert.equal(mayUseLaboratory(snapshot,'member',{organizationId:'tenant-b',teamId:'team-a'},'read'),false);
 assert.equal(mayUseLaboratory(snapshot,'member',{organizationId:'tenant-a',teamId:'team-b'},'read'),false);
 assert.equal(mayUseLaboratory(snapshot,'member',{organizationId:'tenant-a',teamId:'team-a'},'publish'),false);
 assert.equal(mayUseLaboratory({...snapshot,membership:{...snapshot.membership,active:false}},'member',{organizationId:'tenant-a',teamId:'team-a'},'read'),false);
});
test('integration: missing competency evidence remains unknown and never grants a level or certificate',()=>{
 const scope={userId:'member',organizationId:null,canRead:true};
 const view=canonicalCompetencyView([],{userId:scope.userId,organizationId:null},null,new Date('2026-10-26T12:00:00Z'));
 const coverage=diagnoseCompetencyCoverage(view,[],scope);
 assert.equal(coverage.totals.noEvidence,10);
 assert.equal(coverage.awardsCompetency,false);
 assert.equal(coverage.awardsCertificate,false);
 assert.ok(coverage.competencies.every(item=>item.validatedLevel===null&&item.belowTargetOnReviewedEvidence===null));
});
test('integration: a visually ready journey is not grounds for fictional progress',()=>{
 const journey={current:'step2',finished:false,choices:[{id:'a',label:'Option A'}],nodes:[
  {id:'step1',title:'Visited',decision:{sequence:1}},
  {id:'step2',title:'Current',decision:null},
 ]};
 const summary=summarizeJourney(journey);
 assert.equal(summary.recordedDecisions,1);
 assert.equal(summary.completionPercentage,null);
 assert.equal(verifiedStageProgress(null),null);
 assert.equal(verifiedStageProgress({source:'authorized_campaign',title:'Stage',completedSteps:2,totalSteps:5}).percent,40);
});
