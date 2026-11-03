import test from 'node:test';
import assert from 'node:assert/strict';
import {POSITION_WEIGHTS} from '../lib/career-guidance.ts';
import {validateScenario,learnerView} from '../lib/detroid/engine.ts';
import {compileChapter,EMPTY_WORLD} from '../lib/prisma-evolution/narrative/compiler.ts';
import {createSeasonService,memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {replaySeason} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {projectCausalGraph} from '../lib/prisma-evolution/causal-graph.ts';
import {POSITION_TREE_KEYS,POSITION_TREE_STAGES,positionArc,positionTreeManifest,personalPositionProgress,aggregatePositionProgress} from '../lib/prisma-evolution/position-trees.ts';

test('every canonical position has six distinct, unexposed and role-specific authored episodes',()=>{
 const keys=Object.keys(POSITION_WEIGHTS);
 assert.deepEqual([...POSITION_TREE_KEYS].sort(),keys.sort());
 assert.equal(keys.length,16);
 const manifest=positionTreeManifest();
 assert.equal(new Set(manifest.map(x=>x.metric)).size,16);
 assert.equal(new Set(manifest.flatMap(x=>x.titles)).size,16*6);
 const fingerprints=new Set();
 for(const key of POSITION_TREE_KEYS){
   const arc=positionArc(key);
   assert.equal(arc.length,POSITION_TREE_STAGES);
   assert.ok(arc.every(x=>x.status==='draft'),'never auto-release to learners');
   assert.deepEqual(arc.map(x=>x.order),[1,2,3,4,5,6]);
   assert.equal(new Set(arc.map(x=>x.key)).size,6);
   for(const role of ['employee','team_leader','admin']){
     for(const experience of ['new','practiced','senior']){
       const compiled=compileChapter(arc[0],{role,experience,world:EMPTY_WORLD});
       validateScenario(compiled.scenario);
       assert.equal(compiled.scenario.nodes.length,4);
     }
   }
   fingerprints.add(JSON.stringify(arc.map(x=>({title:x.title,metric:Object.keys(x.initial).at(-1),actions:x.nodes[0].choices.map(c=>c.label)}))));
 }
 assert.equal(fingerprints.size,16);
});

async function simulate(position,accelerate=false){
 // Publishing is simulated ONLY inside this unit test; the real authored status remains draft.
 const arc=positionArc(position).map(ch=>({...ch,status:'approved'}));
 const repo=memoryRepository(),service=createSeasonService(arc,repo);
 let view=await service.start({attemptId:'synthetic',actorId:'synthetic-owner',role:'employee',experience:'practiced'});
 let seq=0;
 while(!view.finishedArc&&seq<70){
   const choice=view.node.choices.find(c=>
       accelerate&&view.chapter.order===1&&view.node.node==='brief'&&c.id==='accelerate')
     ??view.node.choices.find(c=>accelerate&&view.chapter.order===3&&view.node.node==='checkpoint'&&c.id==='revisit')
     ??view.node.choices.find(c=>accelerate&&view.node.node==='recovery'&&c.id==='repair')
     ??view.node.choices[0];
   assert.ok(choice,'reachable choice exists at every step');
   view=await service.decide('synthetic','synthetic-owner',view.revision,{
     requestId:'cmd'+seq++,node:view.node.node,choice:choice.id,reason:'Revisaré el impacto acumulado antes de actuar.',confidence:60,assistance:'independent',
   });
 }
 assert.ok(view.finishedArc,'all six chapters can be finished');
 const attempt=await repo.load('synthetic');
 return {arc,attempt,played:replaySeason(arc,attempt),service};
}

test('all 16 positions reach completion without dead ends',async()=>{
 for(const key of POSITION_TREE_KEYS){
   const {played}=await simulate(key);
   const p=personalPositionProgress(key,played);
   assert.equal(p.stagesFinished,6,key);
   assert.equal(p.completionPercent,100,key);
   assert.equal(p.weightedExposurePercent,100,key);
   assert.equal(p.basis,'fictional_simulation');
   assert.equal(p.notJobPerformance,true);
 }
});

test('an early shortcut changes later choices and is linked back two chapters',async()=>{
 const position='customer_support';
 const fast=await simulate(position,true);
 const careful=await simulate(position,false);
 const graph=projectCausalGraph(fast.played);
 assert.ok(graph.edges.some(e=>e.kind==='carry'&&e.crossChapter&&
   graph.nodes.find(n=>n.id===e.from)?.stage===1&&graph.nodes.find(n=>n.id===e.to)?.stage===3));
 assert.ok(fast.played[2].state.events.some(e=>e.node==='checkpoint'&&e.choice==='revisit'));
 assert.ok(fast.played[2].state.events.some(e=>e.node==='recovery'&&e.choice==='repair'));
 assert.ok(!careful.played[2].state.events.some(e=>e.choice==='revisit'));
 assert.ok(personalPositionProgress(position,fast.played).recovered>=1);
 assert.deepEqual(projectCausalGraph(fast.played),projectCausalGraph(replaySeason(fast.arc,structuredClone(fast.attempt))));
});

test('unvisited future content stays hidden in learner view',()=>{
 const chapter=positionArc('project_manager')[2];
 const compiled=compileChapter(chapter,{role:'employee',experience:'senior',world:EMPTY_WORLD});
 const view=learnerView(compiled.scenario,[]);
 const json=JSON.stringify(view);
 for(const forbidden of ['flags','hooks','carry','later','minimumMetrics','all future nodes','risk:']){
   assert.ok(!json.includes('"'+forbidden+'"'),forbidden);
 }
 assert.ok(!view.choices.some(c=>c.id==='revisit'));
});

test('manager/admin aggregate suppresses small cells and refuses mixed organizations',async()=>{
 const p=personalPositionProgress('customer_success',(await simulate('customer_success')).played);
 const records=Array.from({length:6},()=>({...p,organizationId:'org-a'}));
 assert.deepEqual(aggregatePositionProgress('org-a',records.slice(0,4)),[]);
 const view=aggregatePositionProgress('org-a',records);
 assert.equal(view.length,1);
 assert.equal(view[0].participants,6);
 assert.equal(view[0].averageCompletion,100);
 assert.equal(view[0].possibleStages,36);
 assert.equal(view[0].notJobPerformance,true);
 assert.ok(!JSON.stringify(view).includes('events'));
 assert.ok(!JSON.stringify(view).includes('choice'));
 assert.throws(()=>aggregatePositionProgress('org-b',records),/INVALID_ANALYTICS_SCOPE/);
});

test('role catalog never mutates canonical source weights or advertises certification',()=>{
 assert.ok(POSITION_TREE_KEYS.length===Object.keys(POSITION_WEIGHTS).length);
 const manifest=JSON.stringify(positionTreeManifest());
 assert.ok(manifest.includes('"status":"draft"'));
 assert.ok(!manifest.includes('certified'));
});
