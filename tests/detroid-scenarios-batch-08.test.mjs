import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScenario,replay,decide,learnerView} from '../lib/detroid/engine.ts';
import {DETROID_AUTHORED_SCENARIOS,DETROID_BATCH_08_SCENARIOS,DETROID_CHAPTER_INVENTORY} from '../lib/detroid/scenarios/index.ts';
import {DETROID_BATCH_08_EDITORIAL} from '../lib/detroid/scenarios/editorial.ts';

const command=(node,choice)=>({
 requestId:'batch08-'+node,node,choice,
 reason:'Contrasté información, condiciones de acceso, límites de evidencia y resultados alternativos.',
 confidence:70,assistance:'independent'
});
function enumerate(s){
 const paths=[];
 function visit(commands){
  const state=replay(s,commands);
  if(state.finished){paths.push({commands,state});return;}
  const current=s.nodes.find(n=>n.id===state.node);
  assert.ok(current&&current.choices.length>=2);
  for(const choice of current.choices)visit([...commands,command(current.id,choice.id)]);
 }
 visit([]);return paths;
}

test('all 24 chapters have unique IDs and versions; only first chapter is served in sandbox',()=>{
 assert.equal(DETROID_AUTHORED_SCENARIOS.length,24);
 assert.equal(DETROID_CHAPTER_INVENTORY.length,24);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.map(x=>x.chapterNumber),Array.from({length:24},(_,i)=>i+1));
 assert.equal(new Set(DETROID_AUTHORED_SCENARIOS.map(s=>s.id)).size,24);
 assert.equal(DETROID_CHAPTER_INVENTORY[0].scenarioId,'account-in-risk');
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='active_sandbox').length,1);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='candidate_unwired').length,23);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='editorial_only').length,0);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.map(x=>x.scenarioId),DETROID_AUTHORED_SCENARIOS.map(x=>x.id));
 assert.ok(DETROID_AUTHORED_SCENARIOS.every(s=>s.version===1));
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.slice(22,24).map(x=>x.scenarioId),DETROID_BATCH_08_SCENARIOS.map(x=>x.id));
});

const expected=[1392,4256];
for(const [index,scenario] of DETROID_BATCH_08_SCENARIOS.entries()){
 const chapter=23+index,meta=DETROID_BATCH_08_EDITORIAL[index];

 test('chapter '+chapter+' is a complete, deterministic and engine-valid case',()=>{
  assert.doesNotThrow(()=>validateScenario(scenario));
  const paths=enumerate(scenario);
  assert.equal(paths.length,expected[index],'route change requires independent editorial review');
  assert.equal(new Set(paths.map(x=>x.state.node)).size,2);
  assert.ok(paths.every(x=>x.state.finished&&x.state.pending.length===0));
  assert.ok(paths.every(x=>x.state.events.length>=8&&x.state.events.length<scenario.nodes.length));
  assert.ok(paths.every(x=>Object.values(x.state.metrics).every(Number.isFinite)));
  assert.ok(new Set(paths.map(x=>JSON.stringify(x.state.metrics))).size>50);
  for(const p of [paths[0],paths[Math.floor(paths.length/2)],paths.at(-1)]){
   assert.deepEqual(replay(scenario,structuredClone(p.commands)),p.state);
  }
 });

 test('chapter '+chapter+' applies every deferred effect exactly once at its intended node',()=>{
  const paths=enumerate(scenario);
  assert.ok(paths.some(p=>p.state.events.some(e=>e.triggered.length)));
  for(const {commands,state} of paths){
   const scheduled=new Map();
   for(const [i,cmd] of commands.entries()){
    const chosen=scenario.nodes.find(n=>n.id===cmd.node).choices.find(c=>c.id===cmd.choice);
    for(const [j,effect] of (chosen.later??[]).entries())scheduled.set((i+1)+'-'+j,effect.at);
   }
   const observed=[];
   for(const [i,event] of state.events.entries()){
    assert.equal(event.sequence,i+1);
    const choice=scenario.nodes.find(n=>n.id===event.node).choices.find(c=>c.id===event.choice);
    for(const key of event.triggered){
     assert.equal(scheduled.get(key),choice.next);
     observed.push(key);
    }
   }
   assert.equal(observed.length,scheduled.size);
   assert.equal(new Set(observed).size,observed.length);
  }
 });

 test('chapter '+chapter+' enforces idempotency and prevents skipped or tampered decisions',()=>{
  const before=JSON.stringify(scenario);
  const first=scenario.nodes.find(n=>n.id===scenario.start);
  const input=command(first.id,first.choices[0].id);
  const accepted=decide(scenario,[],input);
  assert.deepEqual(decide(scenario,[input],input),accepted);
  assert.throws(()=>decide(scenario,[input],{...input,reason:'He cambiado el motivo de esta decisión ya confirmada.'}),/IDEMPOTENCY_CONFLICT/);
  assert.throws(()=>decide(scenario,[],command('future','invalid')),/STALE_DECISION/);
  assert.throws(()=>decide(scenario,[],command(scenario.start,'invalid')),/INVALID_TRANSITION/);
  assert.throws(()=>decide(scenario,[],{...input,confidence:110}),/INVALID_COMMAND/);
  assert.equal(JSON.stringify(scenario),before);
 });

 test('chapter '+chapter+' shows no future scenes or private editorial metadata',()=>{
  const paths=enumerate(scenario);
  for(const path of [paths[0],paths[Math.floor(paths.length/2)],paths.at(-1)]){
   for(let step=0;step<=path.commands.length;step++){
    const view=learnerView(scenario,path.commands.slice(0,step));
    const current=scenario.nodes.find(n=>n.id===view.node);
    assert.deepEqual(view.choices,current.choices.map(c=>({id:c.id,label:c.label})));
    const visible=JSON.stringify(view);
    for(const other of scenario.nodes.filter(n=>n.id!==current.id))assert.ok(!visible.includes(other.title),'future narrative leaked');
    for(const k of ['pending','later','actors','humanReview','editorial','certificate','competencyLevel','validatedLevel']){
     assert.ok(!Object.hasOwn(view,k));
    }
   }
  }
 });

 test('chapter '+chapter+' includes full editorial and valid choices without automatic accreditation',()=>{
  assert.equal(meta.chapterNumber,chapter);
  assert.equal(meta.locale,'es');
  assert.deepEqual(meta.missingLocales,['en','pt','fr']);
  assert.equal(meta.company.fictional,true);
  assert.ok(meta.actors.length>=5);
  assert.ok(meta.role.competencyKeys.length>=5);
  assert.ok(meta.information.uncertainAtStart.length>=4);
  assert.equal(meta.humanReview.questions.length,4);
  const nodes=new Map(scenario.nodes.map(n=>[n.id,n]));
  const notes=new Set(meta.decisionNotes.map(n=>n.nodeId));
  const ends=new Set(meta.terminalNotes.map(n=>n.nodeId));
  assert.equal(nodes.size,scenario.nodes.length);
  assert.equal(notes.size,scenario.nodes.filter(n=>!n.terminal).length);
  assert.equal(ends.size,2);
  for(const node of scenario.nodes){
   if(node.terminal){assert.equal(node.choices.length,0);assert.ok(ends.has(node.id));}
   else{assert.ok(notes.has(node.id));assert.ok(node.choices.length>=2);}
   for(const c of node.choices){
    assert.ok(nodes.has(c.next));assert.ok(c.label.length>=30);
    for(const [key,value] of Object.entries(c.delta))assert.ok(Object.hasOwn(scenario.initial,key)&&Number.isFinite(value));
    for(const later of c.later??[]){
     assert.ok(nodes.has(later.at));
     for(const [key,value] of Object.entries(later.delta))assert.ok(Object.hasOwn(scenario.initial,key)&&Number.isFinite(value));
    }
   }
  }
  for(const k of ['actors','humanReview','editorial','competencyLevel','certification'])assert.ok(!Object.hasOwn(scenario,k));
 });

 test('chapter '+chapter+' rejects malicious metrics, cycles, unreachable nodes and invalid deferred targets',()=>{
  const clone=()=>structuredClone(scenario);
  const cycle=clone();cycle.nodes.find(n=>n.id===cycle.start).choices[0].next=cycle.start;
  assert.throws(()=>validateScenario(cycle),/SCENARIO_CYCLE/);
  const orphan=clone();orphan.nodes.push({id:'qa-orphan',title:'Escena sin ruta de entrada',terminal:true,choices:[]});
  assert.throws(()=>validateScenario(orphan),/UNREACHABLE_NODE/);
  const metric=clone();metric.nodes.find(n=>n.id===metric.start).choices[0].delta={unknown_score:5};
  assert.throws(()=>validateScenario(metric),/INVALID_METRICS/);
  const effect=clone();effect.nodes.find(n=>n.id===effect.start).choices[0].later=[{at:'bad-target',delta:{risk:3}}];
  assert.throws(()=>validateScenario(effect),/INVALID_EFFECT/);
 });
}

test('chapter 23 exercises a new sector without any real booking, release, access or contract',()=>{
 const s=DETROID_BATCH_08_SCENARIOS[0];
 assert.equal(DETROID_BATCH_08_EDITORIAL[0].stageId,'demonstrate');
 for(const path of [enumerate(s)[0],enumerate(s).at(-1)]){
  for(const key of ['actualReservation','contractSigned','accessGranted','productionReleased','certificate'])assert.ok(!Object.hasOwn(path.state,key));
 }
});

test('chapter 24 preserves consent and choice without assigning jobs, levels or promotion',()=>{
 const s=DETROID_BATCH_08_SCENARIOS[1],end=enumerate(s).at(-1).state;
 assert.equal(DETROID_BATCH_08_EDITORIAL[1].stageId,'demonstrate');
 for(const key of ['assignedJob','promotionGranted','validatedLevel','careerRank','certification','employeeScore'])assert.ok(!Object.hasOwn(end,key));
});
