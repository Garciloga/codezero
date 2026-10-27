import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScenario,replay,decide,learnerView} from '../lib/detroid/engine.ts';
import {
 DETROID_BATCH_01_SCENARIOS,DETROID_BATCH_02_SCENARIOS,
 DETROID_BATCH_03_SCENARIOS,DETROID_BATCH_04_SCENARIOS,
 DETROID_AUTHORED_SCENARIOS,DETROID_CHAPTER_INVENTORY
} from '../lib/detroid/scenarios/index.ts';
import {DETROID_BATCH_04_EDITORIAL} from '../lib/detroid/scenarios/editorial.ts';

const command=(node,choice)=>({
 node,choice,requestId:'batch04-'+node,
 reason:'Comparé las fuentes, las consecuencias y el límite de mi autorización.',
 confidence:68,assistance:'independent'
});
function walkAll(scenario){
 const completed=[];
 function walk(commands){
  const state=replay(scenario,commands);
  if(state.finished){completed.push({commands,state});return;}
  const current=scenario.nodes.find(n=>n.id===state.node);
  assert.ok(current && current.choices.length>=2,'no nonterminal dead end');
  for(const choice of current.choices)walk([...commands,command(current.id,choice.id)]);
 }
 walk([]);return completed;
}

test('24-chapter catalog preserves original scenario and has 12 unwired authored chapters',()=>{
 assert.equal(DETROID_CHAPTER_INVENTORY.length,24);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.map(x=>x.chapterNumber),Array.from({length:24},(_,i)=>i+1));
 assert.equal(DETROID_BATCH_01_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_02_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_03_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_04_SCENARIOS.length,3);
 assert.equal(DETROID_AUTHORED_SCENARIOS.length,13);
 assert.equal(new Set(DETROID_AUTHORED_SCENARIOS.map(x=>x.id)).size,13);
 assert.equal(DETROID_CHAPTER_INVENTORY[0].scenarioId,'account-in-risk');
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='active_sandbox').length,1);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='candidate_unwired').length,12);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='editorial_only').length,11);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.slice(10,13).map(x=>x.scenarioId),DETROID_BATCH_04_SCENARIOS.map(x=>x.id));
});

const routeCounts=[960,848,1872];
for(const [idx,scenario] of DETROID_BATCH_04_SCENARIOS.entries()){
 const chapter=idx+11,editorial=DETROID_BATCH_04_EDITORIAL[idx];
 test('chapter '+chapter+' accepts all terminal routes with deterministic engine replay',()=>{
  assert.doesNotThrow(()=>validateScenario(scenario));
  const routes=walkAll(scenario);
  assert.equal(routes.length,routeCounts[idx],'update route registry only after human review');
  assert.equal(new Set(routes.map(x=>x.state.node)).size,2);
  assert.ok(routes.every(x=>x.state.finished&&x.state.pending.length===0));
  assert.ok(routes.every(x=>Object.values(x.state.metrics).every(Number.isFinite)));
  assert.ok(routes.every(x=>JSON.stringify(replay(scenario,structuredClone(x.commands)))===JSON.stringify(x.state)));
  assert.ok(new Set(routes.map(x=>JSON.stringify(x.state.metrics))).size>50);
  assert.ok(routes.every(x=>x.state.events.length>=6&&x.state.events.length<scenario.nodes.length));
 });

 test('chapter '+chapter+' realizes every delayed effect once and at intended causal destination',()=>{
  const routes=walkAll(scenario);
  assert.ok(routes.some(x=>x.state.events.some(e=>e.triggered.length>0)));
  for(const {commands,state} of routes){
   const scheduled=new Map();
   for(const [index,cmd] of commands.entries()){
    const choice=scenario.nodes.find(n=>n.id===cmd.node).choices.find(c=>c.id===cmd.choice);
    for(const [offset,effect] of (choice.later??[]).entries()){
     scheduled.set((index+1)+'-'+offset,effect.at);
    }
   }
   const observed=[];
   for(const event of state.events){
    const next=scenario.nodes.find(n=>n.id===event.node).choices.find(c=>c.id===event.choice).next;
    for(const key of event.triggered){
     assert.equal(scheduled.get(key),next);
     observed.push(key);
    }
   }
   assert.equal(observed.length,scheduled.size,'no deferred effect silently discarded');
   assert.equal(new Set(observed).size,observed.length,'no duplicated causal effect');
  }
 });

 test('chapter '+chapter+' rejects skipped nodes and edited idempotency keys',()=>{
  const original=JSON.stringify(scenario);
  const firstNode=scenario.nodes.find(n=>n.id===scenario.start);
  const first=command(firstNode.id,firstNode.choices[0].id);
  const committed=decide(scenario,[],first);
  assert.deepEqual(decide(scenario,[first],first),committed);
  assert.throws(()=>decide(scenario,[first],{...first,reason:'Intenté reemplazar una justificación ya confirmada.'}),/IDEMPOTENCY_CONFLICT/);
  assert.throws(()=>decide(scenario,[],command('future-node','invalid')),/STALE_DECISION/);
  assert.throws(()=>decide(scenario,[],command(scenario.start,'unrecognized')),/INVALID_TRANSITION/);
  assert.throws(()=>decide(scenario,[],{...first,confidence:101}),/INVALID_COMMAND/);
  assert.equal(JSON.stringify(scenario),original);
 });

 test('chapter '+chapter+' client view has no future narrative, effects or editor dossiers',()=>{
  const sample=walkAll(scenario)[0];
  for(let n=0;n<=sample.commands.length;n++){
   const view=learnerView(scenario,sample.commands.slice(0,n));
   const node=scenario.nodes.find(x=>x.id===view.node);
   assert.deepEqual(view.choices,node.choices.map(c=>({id:c.id,label:c.label})));
   const visible=JSON.stringify(view);
   for(const hidden of scenario.nodes.filter(x=>x.id!==node.id)){
    assert.ok(!visible.includes(hidden.title),'unvisited title leakage');
   }
   for(const secret of ['later','pending','editorial','humanReview','rubric','certification','competencyLevel']){
    assert.ok(!Object.hasOwn(view,secret));
   }
  }
 });

 test('chapter '+chapter+' verifies editorial references, roles, choices and real locale coverage',()=>{
  assert.equal(editorial.chapterNumber,chapter);
  assert.equal(editorial.locale,'es');
  assert.deepEqual(editorial.missingLocales,['en','pt','fr']);
  assert.equal(editorial.company.fictional,true);
  assert.ok(editorial.role.competencyKeys.length>=5);
  assert.ok(editorial.actors.length>=5);
  assert.ok(editorial.information.uncertainAtStart.length>=4);
  assert.equal(editorial.humanReview.questions.length,4);
  const nodes=new Map(scenario.nodes.map(x=>[x.id,x]));
  const notes=new Set(editorial.decisionNotes.map(x=>x.nodeId));
  const ends=new Set(editorial.terminalNotes.map(x=>x.nodeId));
  assert.equal(nodes.size,scenario.nodes.length);
  assert.equal(notes.size,scenario.nodes.filter(x=>!x.terminal).length);
  assert.equal(ends.size,2);
  for(const node of scenario.nodes){
   if(node.terminal){assert.equal(node.choices.length,0);assert.ok(ends.has(node.id));}
   else {assert.ok(notes.has(node.id));assert.ok(node.choices.length>=2);}
   for(const choice of node.choices){
    assert.ok(nodes.has(choice.next));
    assert.ok(choice.label.length>=30);
    for(const [key,value] of Object.entries(choice.delta)){
      assert.ok(Object.hasOwn(scenario.initial,key)&&Number.isFinite(value));
    }
    for(const effect of choice.later??[]){
     assert.ok(nodes.has(effect.at));
     for(const [key,value] of Object.entries(effect.delta)){
      assert.ok(Object.hasOwn(scenario.initial,key)&&Number.isFinite(value));
     }
    }
   }
  }
  for(const forbidden of ['actors','editorial','humanReview','competencyLevel','certification']){
   assert.ok(!Object.hasOwn(scenario,forbidden));
  }
 });

 test('chapter '+chapter+' editor validator rejects cycles, orphans and injected metrics/effects',()=>{
  const clone=()=>structuredClone(scenario);
  const cycle=clone();cycle.nodes.find(x=>x.id===cycle.start).choices[0].next=cycle.start;
  assert.throws(()=>validateScenario(cycle),/SCENARIO_CYCLE/);
  const orphan=clone();orphan.nodes.push({id:'orphan',title:'Escena aislada',terminal:true,choices:[]});
  assert.throws(()=>validateScenario(orphan),/UNREACHABLE_NODE/);
  const metric=clone();metric.nodes.find(x=>x.id===metric.start).choices[0].delta={invented:5};
  assert.throws(()=>validateScenario(metric),/INVALID_METRICS/);
  const effect=clone();effect.nodes.find(x=>x.id===effect.start).choices[0].later=[{at:'invalid-target',delta:{risk:5}}];
  assert.throws(()=>validateScenario(effect),/INVALID_EFFECT/);
 });
}

test('quality delivery and industrial dependency endings do not activate unsafe production actions',()=>{
 const first=DETROID_BATCH_04_SCENARIOS[0],third=DETROID_BATCH_04_SCENARIOS[2];
 for(const s of [first,third]){
  const all=walkAll(s);
  assert.ok(all.length>100);
  for(const {state} of [all[0],all.at(-1)]){
   for(const forbidden of ['releasedToProduction','authorizationGranted','certificate','competencyScore','validatedLevel']){
    assert.ok(!Object.hasOwn(state,forbidden));
   }
  }
 }
});

test('the learning-verification scenario separates fictional outcome metrics from academic evidence',()=>{
 const s=DETROID_BATCH_04_SCENARIOS[1],view=learnerView(s,[]);
 assert.ok(Object.hasOwn(view,'metrics'));
 assert.ok(!Object.hasOwn(view,'validatedCompetency'));
 assert.ok(!Object.hasOwn(view,'evidenceAwarded'));
 assert.ok(!Object.hasOwn(s,'validatedLevel'));
 assert.equal(DETROID_BATCH_04_EDITORIAL[1].stageId,'execute');
});
