import test from 'node:test';
import assert from 'node:assert/strict';
import {decide,learnerView,replay,validateScenario} from '../lib/detroid/engine.ts';
import {
 DETROID_BATCH_01_SCENARIOS,DETROID_BATCH_02_SCENARIOS,DETROID_BATCH_03_SCENARIOS,
 DETROID_BATCH_04_SCENARIOS,DETROID_BATCH_05_SCENARIOS,DETROID_BATCH_06_SCENARIOS,
 DETROID_AUTHORED_SCENARIOS,DETROID_CHAPTER_INVENTORY
} from '../lib/detroid/scenarios/index.ts';
import {DETROID_BATCH_06_EDITORIAL} from '../lib/detroid/scenarios/editorial.ts';

const command=(node,choice)=>({
 requestId:'batch06-'+node,node,choice,
 reason:'Distinguí hechos, intereses, riesgos, asistencia y autorizaciones de cada alternativa.',
 confidence:69,assistance:'independent'
});
function exhaustive(scenario){
 const finished=[];
 function visit(history){
  const state=replay(scenario,history);
  if(state.finished){finished.push({history,state});return;}
  const scene=scenario.nodes.find(x=>x.id===state.node);
  assert.ok(scene && scene.choices.length>=2);
  for(const choice of scene.choices)visit([...history,command(scene.id,choice.id)]);
 }
 visit([]);return finished;
}
test('eight editorial stages, 24 chapters: 1 sandbox, 23 unpublished candidates and 0 editorial-only',()=>{
 assert.equal(DETROID_CHAPTER_INVENTORY.length,24);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.map(x=>x.chapterNumber),Array.from({length:24},(_,i)=>i+1));
 for(const batch of [
  DETROID_BATCH_01_SCENARIOS,DETROID_BATCH_02_SCENARIOS,DETROID_BATCH_03_SCENARIOS,
  DETROID_BATCH_04_SCENARIOS,DETROID_BATCH_05_SCENARIOS,DETROID_BATCH_06_SCENARIOS
 ])assert.equal(batch.length,3);
 assert.equal(DETROID_AUTHORED_SCENARIOS.length,24);
 assert.equal(new Set(DETROID_AUTHORED_SCENARIOS.map(x=>x.id)).size,24);
 assert.equal(DETROID_CHAPTER_INVENTORY[0].scenarioId,'account-in-risk');
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='active_sandbox').length,1);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='candidate_unwired').length,23);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='editorial_only').length,0);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.slice(16,19).map(x=>x.scenarioId),DETROID_BATCH_06_SCENARIOS.map(x=>x.id));
});
const routesExpected=[1128,2928,1464];
for(const [index,scenario] of DETROID_BATCH_06_SCENARIOS.entries()){
 const number=index+17,editorial=DETROID_BATCH_06_EDITORIAL[index];
 test('chapter '+number+': validateScenario and deterministic replay for every path',()=>{
  assert.doesNotThrow(()=>validateScenario(scenario));
  const all=exhaustive(scenario);
  assert.equal(all.length,routesExpected[index],'route drift requires editorial review');
  assert.ok(all.every(x=>x.state.finished&&x.state.pending.length===0));
  assert.equal(new Set(all.map(x=>x.state.node)).size,2);
  assert.ok(new Set(all.map(x=>JSON.stringify(x.state.metrics))).size>100);
  assert.ok(all.every(x=>Object.values(x.state.metrics).every(Number.isFinite)));
  assert.ok(all.every(x=>x.state.events.length>=7&&x.state.events.length<scenario.nodes.length));
  assert.ok(all.every(x=>JSON.stringify(replay(scenario,structuredClone(x.history)))===JSON.stringify(x.state)));
 });
 test('chapter '+number+': all delayed effects fire once at their intended destination',()=>{
  const all=exhaustive(scenario);
  assert.ok(all.some(x=>x.state.events.some(event=>event.triggered.length)));
  for(const {history,state} of all){
   const scheduled=new Map();
   for(const [i,cmd] of history.entries()){
    const choice=scenario.nodes.find(x=>x.id===cmd.node).choices.find(x=>x.id===cmd.choice);
    for(const [j,ef] of (choice.later??[]).entries())scheduled.set((i+1)+'-'+j,ef.at);
   }
   const actual=[];
   for(const [i,event] of state.events.entries()){
    assert.equal(event.sequence,i+1);
    const target=scenario.nodes.find(x=>x.id===event.node).choices.find(x=>x.id===event.choice).next;
    for(const key of event.triggered){
     assert.equal(scheduled.get(key),target);
     actual.push(key);
    }
   }
   assert.equal(actual.length,scheduled.size);
   assert.equal(new Set(actual).size,actual.length);
  }
 });
 test('chapter '+number+': safe learnerView never discloses editorial or future narrative',()=>{
  const sample=exhaustive(scenario)[0];
  for(let i=0;i<=sample.history.length;i++){
   const view=learnerView(scenario,sample.history.slice(0,i));
   const scene=scenario.nodes.find(x=>x.id===view.node);
   assert.equal(view.title,scene.title);
   assert.deepEqual(view.choices,scene.choices.map(x=>({id:x.id,label:x.label})));
   const serialized=JSON.stringify(view);
   for(const unseen of scenario.nodes.filter(x=>x.id!==scene.id)){
    assert.ok(!serialized.includes(unseen.title),'future scene leaked');
   }
   for(const secret of ['pending','later','humanReview','editorial','actors','rubric','certification','competencyLevel']){
    assert.ok(!Object.hasOwn(view,secret));
   }
  }
 });
 test('chapter '+number+': idempotency and strict command validation',()=>{
  const original=JSON.stringify(scenario);
  const first=scenario.nodes.find(x=>x.id===scenario.start);
  const c=command(first.id,first.choices[0].id);
  const state=decide(scenario,[],c);
  assert.deepEqual(decide(scenario,[c],c),state);
  assert.throws(()=>decide(scenario,[c],{...c,reason:'Sustituyo una justificación registrada sin nueva autorización.'}),/IDEMPOTENCY_CONFLICT/);
  assert.throws(()=>decide(scenario,[],command('future-scene','fake')),/STALE_DECISION/);
  assert.throws(()=>decide(scenario,[],command(scenario.start,'fake')),/INVALID_TRANSITION/);
  assert.throws(()=>decide(scenario,[],{...c,confidence:120}),/INVALID_COMMAND/);
  assert.equal(JSON.stringify(scenario),original);
 });
 test('chapter '+number+': editorial notes, roles, actors, choices and actual locales are complete',()=>{
  assert.equal(editorial.chapterNumber,number);
  assert.equal(editorial.locale,'es');
  assert.deepEqual(editorial.missingLocales,['en','pt','fr']);
  assert.equal(editorial.company.fictional,true);
  assert.ok(editorial.actors.length>=5);
  assert.ok(editorial.role.competencyKeys.length>=5);
  assert.ok(editorial.information.uncertainAtStart.length>=4);
  assert.equal(editorial.humanReview.questions.length,4);
  const map=new Map(scenario.nodes.map(x=>[x.id,x]));
  const decisions=new Set(editorial.decisionNotes.map(x=>x.nodeId));
  const ends=new Set(editorial.terminalNotes.map(x=>x.nodeId));
  assert.equal(map.size,scenario.nodes.length);
  assert.equal(decisions.size,scenario.nodes.filter(x=>!x.terminal).length);
  assert.equal(ends.size,2);
  for(const n of scenario.nodes){
   if(n.terminal){assert.equal(n.choices.length,0);assert.ok(ends.has(n.id));}
   else{assert.ok(decisions.has(n.id));assert.ok(n.choices.length>=2);}
   for(const choice of n.choices){
    assert.ok(map.has(choice.next));
    assert.ok(choice.label.length>30);
    for(const [k,v] of Object.entries(choice.delta)){assert.ok(Object.hasOwn(scenario.initial,k));assert.ok(Number.isFinite(v));}
    for(const effect of choice.later??[]){
     assert.ok(map.has(effect.at));
     for(const [k,v] of Object.entries(effect.delta)){assert.ok(Object.hasOwn(scenario.initial,k));assert.ok(Number.isFinite(v));}
    }
   }
  }
  for(const privateKey of ['editorial','actors','humanReview','competencyLevel','certificate']){
   assert.ok(!Object.hasOwn(scenario,privateKey));
  }
 });
 test('chapter '+number+': validator rejects cycles, orphan nodes and invalid metrics/effects',()=>{
  const clone=()=>structuredClone(scenario);
  const cycle=clone();cycle.nodes.find(x=>x.id===cycle.start).choices[0].next=cycle.start;
  assert.throws(()=>validateScenario(cycle),/SCENARIO_CYCLE/);
  const orphan=clone();orphan.nodes.push({id:'orphan-audit',title:'Escena sin conexión',terminal:true,choices:[]});
  assert.throws(()=>validateScenario(orphan),/UNREACHABLE_NODE/);
  const invalid=clone();invalid.nodes.find(x=>x.id===invalid.start).choices[0].delta={not_allowed:2};
  assert.throws(()=>validateScenario(invalid),/INVALID_METRICS/);
  const late=clone();late.nodes.find(x=>x.id===late.start).choices[0].later=[{at:'unknown-node',delta:{risk:4}}];
  assert.throws(()=>validateScenario(late),/INVALID_EFFECT/);
 });
}
test('professional exploration is not recruiting, ranking or automatic career assignment',()=>{
 const professional=DETROID_BATCH_06_SCENARIOS[2];
 const some=exhaustive(professional);
 for(const {state} of [some[0],some.at(-1)]){
  for(const denied of ['assignedJob','jobMatch','employeeRanking','promotion','validatedLevel','certificate']){
   assert.ok(!Object.hasOwn(state,denied));
  }
 }
 assert.equal(DETROID_BATCH_06_EDITORIAL[2].stageId,'explore');
});
test('recovery and redesign cases do not authorize production changes or monetary compensation',()=>{
 for(const scenario of DETROID_BATCH_06_SCENARIOS.slice(0,2)){
  const {state}=exhaustive(scenario)[0];
  for(const denied of ['productionReleased','contractSettled','permissionGranted','wageDecision','legalLiability']){
   assert.ok(!Object.hasOwn(state,denied));
  }
 }
});
