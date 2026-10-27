import test from 'node:test';
import assert from 'node:assert/strict';
import {decide,learnerView,replay,validateScenario} from '../lib/detroid/engine.ts';
import {
 DETROID_BATCH_01_SCENARIOS,DETROID_BATCH_02_SCENARIOS,DETROID_BATCH_03_SCENARIOS,
 DETROID_BATCH_04_SCENARIOS,DETROID_BATCH_05_SCENARIOS,DETROID_BATCH_06_SCENARIOS,
 DETROID_BATCH_07_SCENARIOS,DETROID_AUTHORED_SCENARIOS,DETROID_CHAPTER_INVENTORY
} from '../lib/detroid/scenarios/index.ts';
import {DETROID_BATCH_07_EDITORIAL} from '../lib/detroid/scenarios/editorial.ts';

const command=(node,choice)=>({
 requestId:'batch07-'+node,node,choice,
 reason:'Contrasté evidencias, permisos, consecuencias y la ayuda observada antes de decidir.',
 confidence:68,assistance:'independent'
});
const cache=new Map();
function routes(scenario){
 if(cache.has(scenario.id))return cache.get(scenario.id);
 const complete=[];
 function visit(commands){
  const state=replay(scenario,commands);
  if(state.finished){complete.push({commands,state});return;}
  const scene=scenario.nodes.find(n=>n.id===state.node);
  assert.ok(scene && scene.choices.length>=2);
  for(const choice of scene.choices)visit([...commands,command(scene.id,choice.id)]);
 }
 visit([]);
 cache.set(scenario.id,complete);
 return complete;
}

test('inventory: 1 pre-existing sandbox, 23 content candidates, 0 editorial-only chapters',()=>{
 assert.equal(DETROID_CHAPTER_INVENTORY.length,24);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.map(x=>x.chapterNumber),Array.from({length:24},(_,i)=>i+1));
 for(const scenarios of [
  DETROID_BATCH_01_SCENARIOS,DETROID_BATCH_02_SCENARIOS,DETROID_BATCH_03_SCENARIOS,
  DETROID_BATCH_04_SCENARIOS,DETROID_BATCH_05_SCENARIOS,DETROID_BATCH_06_SCENARIOS,
  DETROID_BATCH_07_SCENARIOS
 ])assert.equal(scenarios.length,3);
 assert.equal(DETROID_AUTHORED_SCENARIOS.length,24);
 assert.equal(new Set(DETROID_AUTHORED_SCENARIOS.map(x=>x.id)).size,24);
 assert.equal(DETROID_CHAPTER_INVENTORY[0].scenarioId,'account-in-risk');
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='active_sandbox').length,1);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='candidate_unwired').length,23);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='editorial_only').length,0);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.slice(19,22).map(x=>x.scenarioId),DETROID_BATCH_07_SCENARIOS.map(x=>x.id));
});
const expected=[2640,1284,8544];
for(const [index,scenario] of DETROID_BATCH_07_SCENARIOS.entries()){
 const chapter=index+20,editorial=DETROID_BATCH_07_EDITORIAL[index];

 test('chapter '+chapter+': exhaustive deterministic replay, complete termination and varied outcomes',()=>{
  assert.doesNotThrow(()=>validateScenario(scenario));
  const all=routes(scenario);
  assert.equal(all.length,expected[index],'route count drift; requires narrative review');
  assert.equal(new Set(all.map(x=>x.state.node)).size,2);
  assert.ok(all.every(x=>x.state.finished&&x.state.pending.length===0));
  assert.ok(all.every(x=>x.state.events.length>=7&&x.state.events.length<scenario.nodes.length));
  assert.ok(all.every(x=>Object.values(x.state.metrics).every(Number.isFinite)));
  assert.ok(new Set(all.map(x=>JSON.stringify(x.state.metrics))).size>100);
  // Replaying representative distinct endings avoids duplicating the expensive path census.
  const seen=new Map();
  for(const path of all)if(!seen.has(path.state.node))seen.set(path.state.node,path);
  for(const path of seen.values())assert.equal(JSON.stringify(replay(scenario,structuredClone(path.commands))),JSON.stringify(path.state));
 });

 test('chapter '+chapter+': every declared delayed effect triggers exactly once and on the target scene',()=>{
  const all=routes(scenario);
  assert.ok(all.some(x=>x.state.events.some(event=>event.triggered.length)));
  for(const {commands,state} of all){
   const expectedEffects=new Map();
   for(const [i,cmd] of commands.entries()){
    const choice=scenario.nodes.find(n=>n.id===cmd.node).choices.find(c=>c.id===cmd.choice);
    for(const [j,effect] of (choice.later??[]).entries())expectedEffects.set((i+1)+'-'+j,effect.at);
   }
   const actual=[];
   for(const [i,event] of state.events.entries()){
    assert.equal(event.sequence,i+1);
    const choice=scenario.nodes.find(n=>n.id===event.node).choices.find(c=>c.id===event.choice);
    for(const key of event.triggered){
     assert.equal(expectedEffects.get(key),choice.next);
     actual.push(key);
    }
   }
   assert.equal(actual.length,expectedEffects.size,'pending effects lost');
   assert.equal(new Set(actual).size,actual.length,'effects repeated');
  }
 });

 test('chapter '+chapter+': idempotency and invalid command rejection',()=>{
  const snapshot=JSON.stringify(scenario);
  const first=scenario.nodes.find(n=>n.id===scenario.start);
  const cmd=command(scenario.start,first.choices[0].id);
  const applied=decide(scenario,[],cmd);
  assert.deepEqual(decide(scenario,[cmd],cmd),applied);
  assert.throws(()=>decide(scenario,[cmd],{...cmd,reason:'Intenté alterar la justificación después de registrar el comando.'}),/IDEMPOTENCY_CONFLICT/);
  assert.throws(()=>decide(scenario,[],command('future-scene','none')),/STALE_DECISION/);
  assert.throws(()=>decide(scenario,[],command(scenario.start,'unknown')),/INVALID_TRANSITION/);
  assert.throws(()=>decide(scenario,[],{...cmd,confidence:110}),/INVALID_COMMAND/);
  assert.equal(JSON.stringify(scenario),snapshot);
 });

 test('chapter '+chapter+': learnerView excludes every future title, delta and editor dossier',()=>{
  const all=routes(scenario),samples=[all[0],all[Math.floor(all.length/2)],all.at(-1)];
  for(const path of samples){
   for(let i=0;i<=path.commands.length;i++){
    const view=learnerView(scenario,path.commands.slice(0,i));
    const current=scenario.nodes.find(n=>n.id===view.node);
    assert.deepEqual(view.choices,current.choices.map(c=>({id:c.id,label:c.label})));
    const text=JSON.stringify(view);
    for(const n of scenario.nodes.filter(n=>n.id!==current.id))assert.ok(!text.includes(n.title),'unvisited node title leaked');
    for(const secret of ['pending','later','humanReview','editorial','actors','certificate','competencyLevel'])assert.ok(!Object.hasOwn(view,secret));
   }
  }
 });

 test('chapter '+chapter+': editorial dossier, choices and real locale coverage are consistent',()=>{
  assert.equal(editorial.chapterNumber,chapter);
  assert.equal(editorial.locale,'es');
  assert.deepEqual(editorial.missingLocales,['en','pt','fr']);
  assert.equal(editorial.company.fictional,true);
  assert.ok(editorial.actors.length>=5);
  assert.ok(editorial.role.competencyKeys.length>=5);
  assert.ok(editorial.information.uncertainAtStart.length>=4);
  assert.equal(editorial.humanReview.questions.length,4);
  const notes=new Set(editorial.decisionNotes.map(n=>n.nodeId));
  const ends=new Set(editorial.terminalNotes.map(n=>n.nodeId));
  const nodes=new Map(scenario.nodes.map(n=>[n.id,n]));
  assert.equal(nodes.size,scenario.nodes.length);
  assert.equal(notes.size,scenario.nodes.filter(n=>!n.terminal).length);
  assert.equal(ends.size,2);
  for(const node of scenario.nodes){
   if(node.terminal){assert.equal(node.choices.length,0);assert.ok(ends.has(node.id));}
   else{assert.ok(notes.has(node.id));assert.ok(node.choices.length>=2);}
   for(const choice of node.choices){
    assert.ok(nodes.has(choice.next));
    assert.ok(choice.label.length>=30);
    for(const [key,value] of Object.entries(choice.delta))assert.ok(Object.hasOwn(scenario.initial,key)&&Number.isFinite(value));
    for(const later of choice.later??[]){
     assert.ok(nodes.has(later.at));
     for(const [key,value] of Object.entries(later.delta))assert.ok(Object.hasOwn(scenario.initial,key)&&Number.isFinite(value));
    }
   }
  }
  for(const forbidden of ['actors','humanReview','editorial','competencyLevel','certification'])assert.ok(!Object.hasOwn(scenario,forbidden));
 });

 test('chapter '+chapter+': validator rejects cycles, unreachable scenes, bogus metrics and effects',()=>{
  const clone=()=>structuredClone(scenario);
  const cycle=clone();cycle.nodes.find(n=>n.id===cycle.start).choices[0].next=cycle.start;
  assert.throws(()=>validateScenario(cycle),/SCENARIO_CYCLE/);
  const orphan=clone();orphan.nodes.push({id:'orphan7',title:'Escena aislada',terminal:true,choices:[]});
  assert.throws(()=>validateScenario(orphan),/UNREACHABLE_NODE/);
  const invalidMetric=clone();invalidMetric.nodes.find(n=>n.id===invalidMetric.start).choices[0].delta={unrecognized:3};
  assert.throws(()=>validateScenario(invalidMetric),/INVALID_METRICS/);
  const invalidEffect=clone();invalidEffect.nodes.find(n=>n.id===invalidEffect.start).choices[0].later=[{at:'unknown',delta:{risk:1}}];
  assert.throws(()=>validateScenario(invalidEffect),/INVALID_EFFECT/);
 });
}
test('chapter 20 and 21 results never equate exploration with a certified or assigned job',()=>{
 for(const s of DETROID_BATCH_07_SCENARIOS.slice(0,2)){
  for(const sample of [routes(s)[0],routes(s).at(-1)]){
   for(const denied of ['assignedJob','promotion','jobFit','validatedLevel','certificate','employeeRanking'])assert.ok(!Object.hasOwn(sample.state,denied));
  }
 }
});
test('chapter 22 integrator is not evidence of production release or cross-tenant authorization',()=>{
 const s=DETROID_BATCH_07_SCENARIOS[2],all=routes(s);
 assert.ok(all.length>1000);
 for(const item of [all[0],all.at(-1)]){
  for(const denied of ['productionReleased','authorizationGranted','crossTenantAccess','certification','actualRevenue'])assert.ok(!Object.hasOwn(item.state,denied));
 }
});
