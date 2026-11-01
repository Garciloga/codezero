import test from 'node:test';
import assert from 'node:assert/strict';
import {replay,choiceEligible} from '../lib/detroid/engine.ts';
import {PUBLIC_TREE_SCENARIO,publicDemoCommands,PUBLIC_TREE_PRESETS,publicTreeCounts} from '../lib/prisma-public-demo.ts';
import {PRISMA_ARC} from '../lib/prisma-evolution/narrative/arc.ts';
import {createSeasonService,memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';

const command=(node,choice,i)=>({requestId:'test-'+i,node,choice,reason:'Verificación sintética del motor y sus conexiones.',confidence:60,assistance:'independent'});

test('public demo: every reachable eligible path reaches a declared ending without a dead end',()=>{
 let paths=0,delayed=0;const endings=new Set();
 function walk(commands){const state=replay(PUBLIC_TREE_SCENARIO,commands);assert.ok(commands.length<=PUBLIC_TREE_SCENARIO.nodes.length);
  delayed+=state.events.at(-1)?.triggered.length??0;
  if(state.finished){paths++;endings.add(state.node);return;}
  const node=PUBLIC_TREE_SCENARIO.nodes.find(n=>n.id===state.node);
  const choices=node.choices.filter(c=>choiceEligible(c,state.metrics));assert.ok(choices.length);
  for(const c of choices)walk([...commands,command(node.id,c.id,commands.length)]);
 }
 walk([]);assert.ok(paths>10);assert.ok(delayed>0);assert.deepEqual([...endings].sort(),['close','grow']);
 assert.deepEqual(publicTreeCounts(),{situations:9,alternatives:16,endings:2});
});

test('public demo: presets use the real engine; the promise has a delayed cost and recovery changes the result',()=>{
 const states=Object.fromEntries(Object.entries(PUBLIC_TREE_PRESETS).map(([k,choices])=>[k,replay(PUBLIC_TREE_SCENARIO,publicDemoCommands(PUBLIC_TREE_SCENARIO,choices))]));
 for(const s of Object.values(states))assert.equal(s.finished,true);
 assert.ok(states.promise.events.some(e=>e.triggered.length));
 assert.ok(states.recover.metrics.trust>states.promise.metrics.trust);
 assert.ok(states.recover.metrics.risk<states.promise.metrics.risk);
 assert.equal(states.investigate.node,'grow');assert.equal(states.promise.node,'close');
 assert.throws(()=>publicDemoCommands(PUBLIC_TREE_SCENARIO,['promise','confirm','sell','explore']),/INVALID_TRANSITION/);
});

test('complete annual arc: all roles, experience bands and three choice policies replay and expose only observed causal edges',async()=>{
 for(const role of ['employee','team_leader','admin'])for(const experience of ['new','practiced','senior'])for(const pick of [0,1,-1]){
  const repo=memoryRepository(),service=createSeasonService(PRISMA_ARC,repo);
  let view=await service.start({attemptId:'annual',actorId:'qa',role,experience}),i=0;
  while(!view.finishedArc&&i<600){const c=view.node.choices.at(pick)??view.node.choices[0];assert.ok(c);view=await service.decide('annual','qa',view.revision,command(view.node.node,c.id,i++));}
  assert.equal(view.finishedArc,true,role+experience+pick);assert.equal(view.finishedChapters.length,36);
  const graph=await service.graph('annual','qa'),again=await service.graph('annual','qa');assert.deepEqual(graph,again);
  const ids=new Set(graph.nodes.map(n=>n.id));assert.equal(ids.size,i);
  for(const e of graph.edges){assert.ok(ids.has(e.from)&&ids.has(e.to));assert.notEqual(e.from,e.to);}
  assert.ok(graph.edges.some(e=>e.kind==='carry'&&e.crossChapter));
  if(pick===1)assert.ok(graph.edges.some(e=>e.basis==='observed-effect'));
  await assert.rejects(()=>service.graph('annual','other-user'),/ATTEMPT_NOT_FOUND/);
 }
});

test('causal projection: unsatisfied OR branches and non-selected transition rules never invent causes',async()=>{
 const T=s=>({'es-MX':s});
 const chapter=(key,nodes)=>({key,seasonId:'test-season',order:1,contentVersion:1,status:'published',title:T(key),competencies:[],initial:{trust:50},start:nodes[0].id,nodes});
 const first=chapter('first',[
  {id:'a',title:T('A'),choices:[{id:'set',label:T('Set trigger'),next:'b',delta:{},domains:[],carry:{flags:['trigger']}}]},
  {id:'b',title:T('B'),choices:[{id:'set',label:T('Set unrelated'),next:'end',delta:{},domains:[],carry:{flags:['unrelated']}}]},
  {id:'end',title:T('End'),terminal:true,choices:[]},
 ]);
 const second=chapter('second',[
  {id:'c',when:{any:[{flag:'trigger'},{all:[{flag:'unrelated'},{flag:'absent'}]}]},title:T('C'),choices:[{id:'go',label:T('Go'),next:'end',nextWhen:[{when:{all:[{flag:'unrelated'},{flag:'absent'}]},next:'end'}],delta:{},domains:[]}]},
  {id:'end',title:T('End'),terminal:true,choices:[]},
 ]);
 const service=createSeasonService([first,second],memoryRepository());let v=await service.start({attemptId:'conditions',actorId:'qa',role:'employee',experience:'practiced'});
 for(let i=0;!v.finishedArc;i++)v=await service.decide('conditions','qa',v.revision,command(v.node.node,v.node.choices[0].id,i));
 const g=await service.graph('conditions','qa'),causes=g.edges.filter(e=>e.kind==='carry'&&e.to==='s2e1');
 assert.deepEqual(causes.map(e=>e.from),['s1e1']);
});

test('delayed edges appear only after the engine actually activates an earlier choice',async()=>{
 const service=createSeasonService(PRISMA_ARC,memoryRepository());let v=await service.start({attemptId:'delayed',actorId:'qa',role:'employee',experience:'practiced'});
 v=await service.decide('delayed','qa',v.revision,command(v.node.node,'back-raul',0));
 assert.equal((await service.graph('delayed','qa')).edges.filter(e=>e.basis==='observed-effect').length,0);
 v=await service.decide('delayed','qa',v.revision,command(v.node.node,'ask-ines-estimate',1));
 const g=await service.graph('delayed','qa');
 assert.ok(g.edges.some(e=>e.from==='s1e1'&&e.to==='s1e2'&&e.basis==='observed-effect'));
 assert.equal(g.nodes.length,2);
});
