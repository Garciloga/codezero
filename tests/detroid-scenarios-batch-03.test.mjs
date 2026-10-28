import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScenario,replay,decide,learnerView} from '../lib/detroid/engine.ts';
import {
 DETROID_BATCH_01_SCENARIOS,
 DETROID_BATCH_02_SCENARIOS,
 DETROID_BATCH_03_SCENARIOS,
 DETROID_AUTHORED_SCENARIOS,
 DETROID_CHAPTER_INVENTORY
} from '../lib/detroid/scenarios/index.ts';
import {DETROID_BATCH_03_EDITORIAL} from '../lib/detroid/scenarios/editorial.ts';

const command=(node,choice)=>({
 requestId:'batch03-'+node,node,choice,
 reason:'Analicé limitaciones, decisiones alternativas y riesgos de forma argumentada.',
 confidence:63,assistance:'independent'
});

function paths(scenario){
 const results=[];
 function walk(history){
  const state=replay(scenario,history);
  if(state.finished){results.push({history,state});return;}
  const current=scenario.nodes.find(n=>n.id===state.node);
  assert.ok(current && current.choices.length>=2);
  for(const choice of current.choices)walk([...history,command(current.id,choice.id)]);
 }
 walk([]);
 return results;
}

test('inventory is stable: one existing case, 23 authored but unserved chapters, 0 editorial',()=>{
 assert.equal(DETROID_CHAPTER_INVENTORY.length,24);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='active_sandbox').length,1);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='candidate_unwired').length,23);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='editorial_only').length,0);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.map(x=>x.chapterNumber),Array.from({length:24},(_,i)=>i+1));
 assert.equal(DETROID_CHAPTER_INVENTORY[0].scenarioId,'account-in-risk');
 assert.equal(DETROID_BATCH_01_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_02_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_03_SCENARIOS.length,3);
 assert.equal(DETROID_AUTHORED_SCENARIOS.length,24);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.slice(7,10).map(x=>x.scenarioId),DETROID_BATCH_03_SCENARIOS.map(s=>s.id));
 assert.equal(new Set(DETROID_AUTHORED_SCENARIOS.map(x=>x.id)).size,24);
});

for(const [i,scenario] of DETROID_BATCH_03_SCENARIOS.entries()){
 const chapter=i+8;
 const editorial=DETROID_BATCH_03_EDITORIAL[i];
 const routeCount=[396,1008,896][i];

 test('chapter '+chapter+' validates and exhaustively replays every terminating route',()=>{
  assert.doesNotThrow(()=>validateScenario(scenario));
  const all=paths(scenario);
  assert.equal(all.length,routeCount,'author must review any route count drift');
  assert.equal(new Set(all.map(x=>x.state.node)).size,2);
  assert.ok(all.every(x=>x.state.finished&&x.state.pending.length===0));
  assert.ok(all.every(x=>x.state.events.length>=6&&x.state.events.length<=scenario.nodes.length));
  assert.ok(all.every(x=>Object.values(x.state.metrics).every(Number.isFinite)));
  assert.ok(all.every(x=>JSON.stringify(replay(scenario,structuredClone(x.history)))===JSON.stringify(x.state)));
  assert.ok(new Set(all.map(x=>JSON.stringify(x.state.metrics))).size>30,'outcomes must vary');
 });

 test('chapter '+chapter+' applies all scheduled delayed consequences exactly once',()=>{
  const all=paths(scenario);
  assert.ok(all.some(x=>x.state.events.some(e=>e.triggered.length)));
  for(const {history,state} of all){
   const scheduled=new Map();
   for(const [idx,cmd] of history.entries()){
    const chosen=scenario.nodes.find(x=>x.id===cmd.node).choices.find(x=>x.id===cmd.choice);
    for(const [effectIndex,effect] of (chosen.later??[]).entries()){
     scheduled.set((idx+1)+'-'+effectIndex,effect.at);
    }
   }
   const found=[];
   for(const [idx,event] of state.events.entries()){
    const from=scenario.nodes.find(x=>x.id===event.node);
    const target=from.choices.find(x=>x.id===event.choice).next;
    for(const key of event.triggered){
     assert.equal(scheduled.get(key),target);
     found.push(key);
    }
    assert.equal(event.sequence,idx+1);
   }
   assert.equal(found.length,scheduled.size,'untriggered delayed effect');
   assert.equal(new Set(found).size,found.length,'duplicate effect');
  }
 });

 test('chapter '+chapter+' retains replay idempotency and rejects skipping, tampering, invalid commands',()=>{
  const snapshot=JSON.stringify(scenario);
  const initial=scenario.nodes.find(x=>x.id===scenario.start);
  const first=command(scenario.start,initial.choices[0].id);
  const after=decide(scenario,[],first);
  assert.deepEqual(decide(scenario,[first],first),after);
  assert.throws(()=>decide(scenario,[first],{...first,reason:'Alteré una justificación que ya está registrada.'}),/IDEMPOTENCY_CONFLICT/);
  assert.throws(()=>decide(scenario,[],command('other','invalid')),/STALE_DECISION/);
  assert.throws(()=>decide(scenario,[],command(scenario.start,'invalid')),/INVALID_TRANSITION/);
  assert.throws(()=>decide(scenario,[],{...first,confidence:101}),/INVALID_COMMAND/);
  assert.equal(JSON.stringify(scenario),snapshot,'no mutation of authored scenario');
 });

 test('chapter '+chapter+' reveals only current node, options and observed metrics',()=>{
  const all=paths(scenario);
  const sample=all[0];
  for(let step=0;step<=sample.history.length;step++){
   const known=sample.history.slice(0,step);
   const view=learnerView(scenario,known);
   const current=scenario.nodes.find(x=>x.id===view.node);
   assert.deepEqual(view.choices,current.choices.map(x=>({id:x.id,label:x.label})));
   const text=JSON.stringify(view);
   for(const future of scenario.nodes.filter(x=>x.id!==current.id)){
    assert.ok(!text.includes(future.title),'future title exposed');
   }
   for(const secret of ['pending','later','editorial','humanReview','rubric','competencyLevel','certificate']){
    assert.ok(!Object.hasOwn(view,secret));
   }
  }
 });

 test('chapter '+chapter+' has complete editor dossier, legitimate alternatives and real translation statuses',()=>{
  assert.equal(editorial.chapterNumber,chapter);
  assert.equal(editorial.locale,'es');
  assert.deepEqual(editorial.missingLocales,['en','pt','fr']);
  assert.ok(editorial.company.fictional);
  assert.ok(editorial.actors.length>=4);
  assert.ok(editorial.role.competencyKeys.length>=5);
  assert.ok(editorial.information.uncertainAtStart.length>=4);
  assert.ok(editorial.humanReview.questions.length===4);
  const nodes=new Map(scenario.nodes.map(x=>[x.id,x]));
  const commentary=new Set(editorial.decisionNotes.map(x=>x.nodeId));
  const terminals=new Set(editorial.terminalNotes.map(x=>x.nodeId));
  assert.equal(commentary.size,scenario.nodes.filter(x=>!x.terminal).length);
  assert.equal(terminals.size,2);
  for(const node of scenario.nodes){
   if(node.terminal){assert.ok(terminals.has(node.id));assert.equal(node.choices.length,0);}
   else {assert.ok(commentary.has(node.id));assert.ok(node.choices.length>=2);}
   for(const choice of node.choices){
    assert.ok(nodes.has(choice.next));
    assert.ok(choice.label.length>=30);
    for(const [key,value] of Object.entries(choice.delta)){
      assert.ok(Object.hasOwn(scenario.initial,key));assert.ok(Number.isFinite(value));
    }
    for(const later of choice.later??[]){
     assert.ok(nodes.has(later.at));
     for(const [key,value] of Object.entries(later.delta)){
      assert.ok(Object.hasOwn(scenario.initial,key));assert.ok(Number.isFinite(value));
     }
    }
   }
  }
  assert.ok(!Object.hasOwn(scenario,'humanReview'));
  assert.ok(!Object.hasOwn(scenario,'competencyLevel'));
 });

 test('chapter '+chapter+' rejects cycles, unknown effects, unreachable scenes and rogue metrics',()=>{
  const clone=()=>structuredClone(scenario);
  const cycle=clone();cycle.nodes.find(x=>x.id===cycle.start).choices[0].next=cycle.start;
  assert.throws(()=>validateScenario(cycle),/SCENARIO_CYCLE/);
  const orphan=clone();orphan.nodes.push({id:'orphan',title:'Nodo aislado',terminal:true,choices:[]});
  assert.throws(()=>validateScenario(orphan),/UNREACHABLE_NODE/);
  const metric=clone();metric.nodes.find(x=>x.id===metric.start).choices[0].delta={injected:3};
  assert.throws(()=>validateScenario(metric),/INVALID_METRICS/);
  const later=clone();later.nodes.find(x=>x.id===later.start).choices[0].later=[{at:'missing',delta:{trust:3}}];
  assert.throws(()=>validateScenario(later),/INVALID_EFFECT/);
 });
}

test('scenario outcomes do not score a learner or assign professional certifications',()=>{
 for(const scenario of DETROID_BATCH_03_SCENARIOS){
  const sample=paths(scenario);
  assert.ok(sample.length>100);
  for(const {state} of [sample[0],sample.at(-1)]){
   for(const secret of ['jobFit','score','certification','validatedLevel','promotion','evidenceAwarded']){
    assert.ok(!Object.hasOwn(state,secret));
   }
  }
 }
});

test('increased complexity keeps unchanged first chapter and all earlier chapters distinct',()=>{
 const ids=DETROID_AUTHORED_SCENARIOS.map(s=>s.id);
 assert.equal(ids[0],'account-in-risk');
 assert.deepEqual(ids.slice(7,10),DETROID_BATCH_03_SCENARIOS.map(x=>x.id));
 assert.equal(new Set(ids).size,DETROID_AUTHORED_SCENARIOS.length);
 assert.deepEqual(DETROID_BATCH_03_EDITORIAL.map(x=>x.chapterNumber),[8,9,10]);
});
