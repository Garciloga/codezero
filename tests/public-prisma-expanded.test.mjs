import test from 'node:test';
import assert from 'node:assert/strict';
import {replay, validateScenario} from '../lib/detroid/engine.ts';
import {publicDemoCommands} from '../lib/prisma-public-demo.ts';
import {PUBLIC_EXPANDED_SCENARIO as scenario, PUBLIC_EXPANDED_LAYOUT as layout, PUBLIC_EXPANDED_PRESETS as presets, PUBLIC_NODE_COMPETENCIES as nodeSkills, PUBLIC_CHOICE_COMPETENCY_IMPACTS as skillImpacts, publicCompetencyScores, publicImpactSignals} from '../lib/prisma-public-expanded.ts';

const simulate = choices => replay(scenario,publicDemoCommands(scenario,choices));

test('expanded public map is a fully reachable acyclic scenario with real choices and matching cards',()=>{
 assert.doesNotThrow(()=>validateScenario(scenario));
 assert.equal(scenario.nodes.length,24);
 assert.equal(scenario.nodes.reduce((sum,node)=>sum+node.choices.length,0),53);
 assert.deepEqual(Object.keys(layout).sort(),scenario.nodes.map(node=>node.id).sort());
 for(const node of scenario.nodes){
  assert.ok(layout[node.id].title && layout[node.id].description);
  assert.ok(nodeSkills[node.id]?.length);
  assert.ok(layout[node.id].x>=0 && layout[node.id].y>=0);
 }
 assert.ok(scenario.nodes.every(n=>n.terminal||n.choices.length>0));
});

test('all three public routes finish and unverified promises trigger real delayed penalties',()=>{
 const investigation=simulate(presets.investigate),promise=simulate(presets.promise),recovery=simulate(presets.recover);
 for(const state of [investigation,promise,recovery])assert.equal(state.finished,true);
 assert.equal(investigation.node,'followup');
 assert.equal(promise.node,'followup');
 assert.equal(recovery.node,'followup');
 assert.equal(investigation.events.length,10);
 assert.equal(promise.events.filter(event=>event.triggered.length>0).length,1);
 assert.ok(promise.events.flatMap(event=>event.triggered).length>=3);
 assert.ok(promise.metrics.trust<recovery.metrics.trust);
 assert.ok(promise.metrics.risk>recovery.metrics.risk);
 assert.notDeepEqual(investigation.metrics,promise.metrics);
});

test('competency changes are replayable and estimated indicators use only simulation metrics',()=>{
 const first=publicDemoCommands(scenario,presets.investigate);
 const values=publicCompetencyScores(first);
 assert.ok(values['Análisis']>50);
 assert.ok(values['Criterio']>50);
 assert.equal(publicCompetencyScores([])['Colaboración'],50);
 assert.ok(publicCompetencyScores(publicDemoCommands(scenario,presets.promise))['Criterio']<50);
 for(const key of Object.keys(skillImpacts)){
  const [nodeId,choiceId]=key.split(':');
  assert.ok(scenario.nodes.find(n=>n.id===nodeId)?.choices.some(c=>c.id===choiceId),key);
 }
 const impact=publicImpactSignals(simulate(presets.investigate).metrics);
 assert.ok(impact.team>=0&&impact.team<=100&&impact.business>=0&&impact.business<=100);
 assert.notDeepEqual(impact,publicImpactSignals(simulate(presets.promise).metrics));
});

test('every possible public trajectory keeps simulated metrics within 0–100',()=>{
 const byId=new Map(scenario.nodes.map(node=>[node.id,node]));
 let paths=0;
 function walk(nodeId,metrics,pending){
  const node=byId.get(nodeId);
  if(node.terminal){
   paths++;
   for(const [name,value] of Object.entries(metrics))
    assert.ok(value>=0&&value<=100,name+': '+value);
   return;
  }
  for(const choice of node.choices){
   const updated={...metrics};
   for(const [name,delta] of Object.entries(choice.delta))updated[name]+=delta;
   const nextPending=[...pending,...(choice.later??[])];
   for(const effect of nextPending.filter(item=>item.at===choice.next))
    for(const [name,delta] of Object.entries(effect.delta))updated[name]+=delta;
   walk(choice.next,updated,nextPending.filter(item=>item.at!==choice.next));
  }
 }
 walk(scenario.start,scenario.initial,[]);
 assert.equal(paths,5642);
});
