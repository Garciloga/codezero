import test from 'node:test';
import assert from 'node:assert/strict';
import {decide,learnerView,replay,validateScenario} from '../lib/detroid/engine.ts';
import {DETROID_BATCH_01_SCENARIOS,DETROID_CHAPTER_INVENTORY} from '../lib/detroid/scenarios/index.ts';
import {DETROID_BATCH_01_EDITORIAL} from '../lib/detroid/scenarios/editorial.ts';

const command=(node,choice)=>({
  node,choice,requestId:'chapter-'+node,
  reason:'Comparé los datos, intereses y riesgos de las alternativas.',
  confidence:65,assistance:'independent',
});

function exhaustiveRoutes(scenario){
 const routes=[];
 function visit(history){
   const state=replay(scenario,history);
   if(state.finished){routes.push({commands:history,state});return;}
   const node=scenario.nodes.find(item=>item.id===state.node);
   assert.ok(node && !node.terminal);
   for(const choice of node.choices)visit([...history,command(node.id,choice.id)]);
 }
 visit([]);
 return routes;
}

test('editorial inventory preserves all 8 stages x 3 chapters and existing chapter 1',()=>{
 assert.equal(DETROID_CHAPTER_INVENTORY.length,24);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.map(x=>x.chapterNumber),Array.from({length:24},(_,i)=>i+1));
 assert.equal(DETROID_CHAPTER_INVENTORY[0].scenarioId,'account-in-risk');
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='active_sandbox').length,1);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='candidate_unwired').length,12);
 assert.equal(DETROID_CHAPTER_INVENTORY.filter(x=>x.state==='editorial_only').length,11);
 assert.equal(new Set(DETROID_CHAPTER_INVENTORY.map(x=>x.scenarioId).filter(Boolean)).size,13);
});

for(const [index,scenario] of DETROID_BATCH_01_SCENARIOS.entries()){
 const chapter=index+2;
 const editorial=DETROID_BATCH_01_EDITORIAL[index];
 test('chapter '+chapter+': engine validation, complete paths and reproducible metrics',()=>{
   assert.doesNotThrow(()=>validateScenario(scenario));
   assert.equal(editorial.chapterNumber,chapter);
   assert.equal(scenario.version,1);
   assert.ok(editorial.role.competencyKeys.length>=3);
   const all=exhaustiveRoutes(scenario);
   assert.ok(all.length>=50,'must contain meaningful branching');
   assert.ok(all.every(({state})=>state.finished && state.pending.length===0));
   assert.ok(all.every(({state})=>Object.values(state.metrics).every(Number.isFinite)));
   assert.ok(all.every(({commands,state})=>JSON.stringify(replay(scenario,structuredClone(commands)))===JSON.stringify(state)));
   assert.ok(new Set(all.map(({state})=>state.node)).size>=2,'multiple endings');
   assert.ok(new Set(all.map(({state})=>JSON.stringify(state.metrics))).size>10,'distinct consequences');
   assert.ok(all.some(({state})=>state.events.some(event=>event.triggered.length>0)),'at least one delayed effect fires');
   for(const {state} of all){
     const triggers=state.events.flatMap(event=>event.triggered);
     assert.equal(new Set(triggers).size,triggers.length,'each deferred effect fires at most once');
     assert.ok(state.events.every((event,i)=>event.sequence===i+1));
   }
 });

 test('chapter '+chapter+': recorded decisions are idempotent and alternative paths cannot skip nodes',()=>{
   const first=scenario.nodes.find(n=>n.id===scenario.start).choices[0];
   const c=command(scenario.start,first.id);
   const state=decide(scenario,[],c);
   assert.deepEqual(decide(scenario,[c],c),state);
   assert.throws(()=>decide(scenario,[c],{...c,reason:'Cambio material en una solicitud ya procesada.'}),/IDEMPOTENCY_CONFLICT/);
   assert.throws(()=>decide(scenario,[],command('nonexistent','invalid')),/STALE_DECISION/);
   assert.throws(()=>decide(scenario,[],command(scenario.start,'invalid')),/INVALID_TRANSITION/);
 });

 test('chapter '+chapter+': client view does not disclose future scenes, editorial dossiers or effects',()=>{
   const view=learnerView(scenario,[]);
   assert.equal(view.node,scenario.start);
   assert.ok(!Object.hasOwn(view,'pending'));
   assert.ok(!Object.hasOwn(view,'editorial'));
   assert.ok(!Object.hasOwn(view,'humanReview'));
   assert.ok(!Object.hasOwn(view,'rubric'));
   assert.ok(!JSON.stringify(view).includes('later'));
   const initialNode=scenario.nodes.find(n=>n.id===scenario.start);
   assert.deepEqual(view.choices,initialNode.choices.map(c=>({id:c.id,label:c.label})));
   for(const unseen of scenario.nodes.filter(n=>n.id!==scenario.start)){
     assert.ok(!JSON.stringify(view).includes(unseen.title),'future story disclosed');
   }
   const first=initialNode.choices[0];
   const after=learnerView(scenario,[command(scenario.start,first.id)]);
   assert.equal(after.node,first.next);
   assert.equal(after.decisions,1);
 });

 test('chapter '+chapter+': all editorial references, uncertainties and reviews are explicit',()=>{
   const nodes=new Map(scenario.nodes.map(n=>[n.id,n]));
   const noteIds=new Set(editorial.decisionNotes.map(n=>n.nodeId));
   const endings=new Set(editorial.terminalNotes.map(n=>n.nodeId));
   assert.equal(noteIds.size,editorial.decisionNotes.length);
   assert.equal(endings.size,editorial.terminalNotes.length);
   for(const node of scenario.nodes){
     if(node.terminal){assert.ok(endings.has(node.id));assert.equal(node.choices.length,0);}
     else {assert.ok(noteIds.has(node.id));assert.ok(node.choices.length>=2);}
     for(const choice of node.choices){
       assert.ok(nodes.has(choice.next));
       assert.ok(choice.label.length>30,'choices must explain a real tradeoff');
       assert.ok(Object.keys(choice.delta).every(k=>Object.hasOwn(scenario.initial,k)));
       for(const later of choice.later??[]){
         assert.ok(nodes.has(later.at));
         assert.ok(Object.keys(later.delta).every(k=>Object.hasOwn(scenario.initial,k)));
       }
     }
   }
   assert.equal(editorial.locale,'es');
   assert.deepEqual(editorial.missingLocales,['en','pt','fr']);
   assert.equal(editorial.company.fictional,true);
   assert.ok(editorial.actors.length>=4);
   assert.ok(editorial.information.uncertainAtStart.length>=3);
   assert.ok(editorial.humanReview.questions.length>=4);
   assert.ok(!Object.hasOwn(scenario,'rubric'));
   assert.ok(!Object.hasOwn(scenario,'competencyLevel'));
 });

 test('chapter '+chapter+': editor rejects cycles, unreachable nodes and unknown metrics',()=>{
   const cycle=structuredClone(scenario);
   cycle.nodes.find(n=>n.id===cycle.start).choices[0].next=cycle.start;
   assert.throws(()=>validateScenario(cycle),/SCENARIO_CYCLE/);
   const orphan=structuredClone(scenario);
   orphan.nodes.push({id:'orphan',title:'Cierre aislado',terminal:true,choices:[]});
   assert.throws(()=>validateScenario(orphan),/UNREACHABLE_NODE/);
   const wrong=structuredClone(scenario);
   wrong.nodes.find(n=>n.id===wrong.start).choices[0].delta={unknown_metric:9};
   assert.throws(()=>validateScenario(wrong),/INVALID_METRICS/);
 });
}

test('authored chapters and their dossiers remain separate from the live scenario registry',()=>{
 assert.equal(DETROID_BATCH_01_SCENARIOS.length,3);
 assert.equal(DETROID_BATCH_01_EDITORIAL.length,3);
 assert.deepEqual(DETROID_BATCH_01_EDITORIAL.map(x=>x.chapterNumber),[2,3,4]);
 assert.deepEqual(DETROID_CHAPTER_INVENTORY.slice(1,4).map(x=>x.scenarioId),DETROID_BATCH_01_SCENARIOS.map(s=>s.id));
 assert.ok(DETROID_BATCH_01_EDITORIAL.every(x=>x.humanReview.limitations.length>30));
});
