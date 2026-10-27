import test from 'node:test';
import assert from 'node:assert/strict';
import {decide,learnerView,replay,validateScenario} from '../lib/detroid/engine.ts';
import {
 DETROID_BATCH_01_SCENARIOS,DETROID_BATCH_02_SCENARIOS,DETROID_BATCH_03_SCENARIOS,
 DETROID_BATCH_04_SCENARIOS,DETROID_BATCH_05_SCENARIOS,DETROID_AUTHORED_SCENARIOS,
 DETROID_CHAPTER_INVENTORY
} from '../lib/detroid/scenarios/index.ts';
import {DETROID_BATCH_05_EDITORIAL} from '../lib/detroid/scenarios/editorial.ts';

const command=(node,choice)=>({
 requestId:'batch05-'+node,node,choice,
 reason:'Revisé intereses, hechos, autorizaciones, efectos indirectos y límites.',
 confidence:67,assistance:'independent',
});
function exhaustive(scenario){
 const completed=[];
 function walk(history){
  const state=replay(scenario,history);
  if(state.finished){completed.push({history,state});return;}
  const current=scenario.nodes.find(x=>x.id===state.node);
  assert.ok(current && !current.terminal && current.choices.length>=2);
  for(const choice of current.choices)walk([...history,command(current.id,choice.id)]);
 }
 walk([]);return completed;
}
test('24 editorial chapters remain contiguous: chapter 1 live sandbox, chapters 2–24 unpublished',()=>{
 assert.equal(DETROID_CHAPTER_INVENTORY.length,24);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.map(x=>x.chapterNumber),Array.from({length:24},(_,i)=>i+1));
 for(const batch of [
  DETROID_BATCH_01_SCENARIOS,DETROID_BATCH_02_SCENARIOS,
  DETROID_BATCH_03_SCENARIOS,DETROID_BATCH_04_SCENARIOS,DETROID_BATCH_05_SCENARIOS
 ])assert.equal(batch.length,3);
 assert.equal(DETROID_AUTHORED_SCENARIOS.length,24);
 assert.equal(new Set(DETROID_AUTHORED_SCENARIOS.map(x=>x.id)).size,24);
 assert.equal(DETROID_CHAPTER_INVENTORY[0].scenarioId,'account-in-risk');
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='active_sandbox').length,1);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='candidate_unwired').length,23);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='editorial_only').length,0);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.slice(13,16).map(x=>x.scenarioId),DETROID_BATCH_05_SCENARIOS.map(x=>x.id));
});

for(const [idx,scenario] of DETROID_BATCH_05_SCENARIOS.entries()){
 const number=idx+14,meta=DETROID_BATCH_05_EDITORIAL[idx];
 const routeTotal=[1416,2136,3024][idx];

 test('chapter '+number+': engine validation and exhaustive deterministic termination',()=>{
  assert.doesNotThrow(()=>validateScenario(scenario));
  const full=exhaustive(scenario);
  assert.equal(full.length,routeTotal,'route count drift requires editorial review');
  assert.equal(new Set(full.map(x=>x.state.node)).size,2);
  assert.ok(full.every(x=>x.state.finished && x.state.pending.length===0));
  assert.ok(full.every(x=>x.state.events.length>=7 && x.state.events.length<scenario.nodes.length));
  assert.ok(full.every(x=>Object.values(x.state.metrics).every(Number.isFinite)));
  assert.ok(full.every(x=>JSON.stringify(replay(scenario,structuredClone(x.history)))===JSON.stringify(x.state)));
  assert.ok(new Set(full.map(x=>JSON.stringify(x.state.metrics))).size>50);
 });

 test('chapter '+number+': every scheduled delayed effect triggers exactly once at target',()=>{
  const paths=exhaustive(scenario);
  assert.ok(paths.some(x=>x.state.events.some(e=>e.triggered.length>0)));
  for(const {history,state} of paths){
   const scheduled=new Map();
   history.forEach((cmd,index)=>{
    const c=scenario.nodes.find(n=>n.id===cmd.node).choices.find(x=>x.id===cmd.choice);
    for(const [offset,effect] of (c.later??[]).entries())scheduled.set((index+1)+'-'+offset,effect.at);
   });
   const triggered=[];
   for(const [i,event] of state.events.entries()){
    assert.equal(event.sequence,i+1);
    const c=scenario.nodes.find(n=>n.id===event.node).choices.find(x=>x.id===event.choice);
    for(const key of event.triggered){
     assert.equal(scheduled.get(key),c.next);
     triggered.push(key);
    }
   }
   assert.equal(triggered.length,scheduled.size,'no deferred consequence left unresolved');
   assert.equal(new Set(triggered).size,triggered.length,'no duplicate deferred consequence');
  }
 });

 test('chapter '+number+': command replay rejects alteration and illegal transitions',()=>{
  const snapshot=JSON.stringify(scenario);
  const firstNode=scenario.nodes.find(x=>x.id===scenario.start);
  const first=command(firstNode.id,firstNode.choices[0].id);
  const state=decide(scenario,[],first);
  assert.deepEqual(decide(scenario,[first],first),state);
  assert.throws(()=>decide(scenario,[first],{...first,reason:'Intenté reescribir una justificación registrada previamente.'}),/IDEMPOTENCY_CONFLICT/);
  assert.throws(()=>decide(scenario,[],command('unvisited-scene','invalid')),/STALE_DECISION/);
  assert.throws(()=>decide(scenario,[],command(scenario.start,'invalid')),/INVALID_TRANSITION/);
  assert.throws(()=>decide(scenario,[],{...first,confidence:101}),/INVALID_COMMAND/);
  assert.equal(JSON.stringify(scenario),snapshot);
 });

 test('chapter '+number+': learner-facing view never exposes later nodes, future deltas or editor guidance',()=>{
  const route=exhaustive(scenario)[0];
  for(let length=0;length<=route.history.length;length++){
   const view=learnerView(scenario,route.history.slice(0,length));
   const current=scenario.nodes.find(n=>n.id===view.node);
   assert.equal(view.title,current.title);
   assert.deepEqual(view.choices,current.choices.map(x=>({id:x.id,label:x.label})));
   const json=JSON.stringify(view);
   for(const hidden of scenario.nodes.filter(n=>n.id!==current.id)){
    assert.ok(!json.includes(hidden.title),'a future node became visible');
   }
   for(const secret of ['later','pending','editorial','rubric','actors','competencyLevel','certificate','humanReview']){
    assert.ok(!Object.hasOwn(view,secret));
   }
  }
 });

 test('chapter '+number+': editorial dossier is complete and distinct from scenario data',()=>{
  assert.equal(meta.chapterNumber,number);
  assert.equal(meta.locale,'es');
  assert.deepEqual(meta.missingLocales,['en','pt','fr']);
  assert.equal(meta.company.fictional,true);
  assert.ok(meta.actors.length>=5);
  assert.ok(meta.role.competencyKeys.length>=5);
  assert.ok(meta.information.uncertainAtStart.length>=4);
  assert.ok(meta.humanReview.questions.length>=4);
  const nodes=new Map(scenario.nodes.map(n=>[n.id,n]));
  const notes=new Set(meta.decisionNotes.map(n=>n.nodeId));
  const terminalNotes=new Set(meta.terminalNotes.map(n=>n.nodeId));
  assert.equal(nodes.size,scenario.nodes.length);
  assert.equal(notes.size,scenario.nodes.filter(n=>!n.terminal).length);
  assert.equal(terminalNotes.size,2);
  for(const n of scenario.nodes){
   if(n.terminal){assert.equal(n.choices.length,0);assert.ok(terminalNotes.has(n.id));}
   else {assert.ok(notes.has(n.id));assert.ok(n.choices.length>=2);}
   for(const c of n.choices){
    assert.ok(nodes.has(c.next));
    assert.ok(c.label.length>30);
    for(const [k,v] of Object.entries(c.delta)){
     assert.ok(Object.hasOwn(scenario.initial,k));assert.ok(Number.isFinite(v));
    }
    for(const ef of c.later??[]){
     assert.ok(nodes.has(ef.at));
     for(const [k,v] of Object.entries(ef.delta)){
      assert.ok(Object.hasOwn(scenario.initial,k));assert.ok(Number.isFinite(v));
     }
    }
   }
  }
  for(const field of ['actors','editorial','rubric','humanReview','certification','competencyLevel']){
   assert.ok(!Object.hasOwn(scenario,field));
  }
 });

 test('chapter '+number+': invalid cycles, unreachable nodes, metrics and delayed targets are rejected',()=>{
  const clone=()=>structuredClone(scenario);
  const cyclic=clone();cyclic.nodes.find(n=>n.id===cyclic.start).choices[0].next=cyclic.start;
  assert.throws(()=>validateScenario(cyclic),/SCENARIO_CYCLE/);
  const orphan=clone();orphan.nodes.push({id:'orphan-qa',title:'Nodo huérfano',terminal:true,choices:[]});
  assert.throws(()=>validateScenario(orphan),/UNREACHABLE_NODE/);
  const changed=clone();changed.nodes.find(n=>n.id===changed.start).choices[0].delta={intruder:9};
  assert.throws(()=>validateScenario(changed),/INVALID_METRICS/);
  const missing=clone();missing.nodes.find(n=>n.id===missing.start).choices[0].later=[{at:'absent-qa',delta:{risk:2}}];
  assert.throws(()=>validateScenario(missing),/INVALID_EFFECT/);
 });
}

test('communication and negotiation are simulations, not evidence of consent or a signed contract',()=>{
 const a=DETROID_BATCH_05_SCENARIOS[0],b=DETROID_BATCH_05_SCENARIOS[1];
 for(const s of [a,b]){
  const route=exhaustive(s)[0];
  for(const forbidden of ['contractSigned','permissionGranted','smsSent','productionRelease','certificate']){
   assert.ok(!Object.hasOwn(route.state,forbidden));
  }
 }
});
test('impact assessment does not assign personal blame, competence levels or legal liability',()=>{
 const s=DETROID_BATCH_05_SCENARIOS[2],route=exhaustive(s).at(-1),view=learnerView(s,route.history);
 assert.ok(view.finished);
 for(const forbidden of ['legalLiability','competencyLevel','validatedEvidence','employeeRating','certification']){
  assert.ok(!Object.hasOwn(route.state,forbidden));
  assert.ok(!Object.hasOwn(view,forbidden));
 }
});
