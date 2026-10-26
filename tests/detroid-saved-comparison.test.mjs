import test from 'node:test';
import assert from 'node:assert/strict';
import {compareSavedAttempts} from '../lib/detroid/saved-comparison.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
import {replay} from '../lib/detroid/engine.ts';
const command=(node,choice,patch={})=>({node,choice,requestId:node,reason:'Reviso los hechos y los riesgos antes de decidir.',confidence:65,assistance:'independent',...patch});
const original=[command('request','promise'),command('commitment','check'),command('review','recover')];
const alternative=[command('request','investigate'),command('findings','training'),command('commitment','check'),command('review','maintain')];
const source=(id,commands=original,patch={})=>({id,revision:commands.length,scenarioId:scenario.id,scenarioVersion:scenario.version,commands,...patch});

test('saved comparisons align shared scenes rather than positions in branching routes',()=>{
 const result=compareSavedAttempts(scenario,source('left'),source('right',alternative));
 const shared=result.decisions.find(row=>row.node==='commitment');
 assert.equal(shared.left.sequence,2);assert.equal(shared.right.sequence,3);assert.equal(shared.choiceChanged,false);
 assert.deepEqual(result.metrics.find(row=>row.metric==='capacity'),{metric:'capacity',left:25,right:40,difference:15});
 const branch=result.decisions.find(row=>row.node==='findings');
 assert.equal(branch.left,null);assert.equal(branch.right.sequence,2);assert.equal(branch.choiceChanged,null);assert.equal(branch.assistanceChanged,null);
 assert.equal(result.decisions.find(row=>row.node==='request').choiceChanged,true);
});

test('assistance, declared confidence and participant reasoning remain separate factual observations',()=>{
 const changed=original.map(c=>({...c,requestId:'other-'+c.requestId,assistance:'guided',confidence:30,reason:'Usé ayuda para revisar la capacidad y los riesgos.'}));
 const result=compareSavedAttempts(scenario,source('left'),source('right',changed));
 assert.ok(result.decisions.every(row=>row.choiceChanged===false&&row.assistanceChanged===true));
 assert.equal(result.decisions[0].right.reason,changed[0].reason);assert.equal(result.decisions[0].right.confidence,30);
 assert.deepEqual(result.assistance,{left:{guided:0,independent:3},right:{guided:3,independent:0}});
 assert.ok(result.metrics.every(row=>row.difference===0));
 assert.equal(result.sameCase,true);assert.equal(result.requiresReview,true);assert.equal(result.grantsIndependentEvidence,false);
 for(const key of ['competencyLevel','score','jobFit','winner','promotion'])assert.ok(!Object.hasOwn(result,key));
});

test('two saved repeats do not add independence and cannot expose scenes neither attempt visited',()=>{
 const result=compareSavedAttempts(scenario,source('left'),source('right'));
 assert.ok(result.metrics.every(row=>row.difference===0));assert.ok(result.decisions.every(row=>row.choiceChanged===false));
 assert.deepEqual(result.decisions.map(row=>row.node),['request','commitment','review']);
 for(const hidden of ['findings','coordination','pending','rubric','requestId'])assert.ok(!JSON.stringify(result).includes(hidden));
 assert.deepEqual(result.left,{id:'left',revision:3});assert.deepEqual(result.right,{id:'right',revision:3});
});

test('comparison rejects the same attempt, incomplete routes and incompatible scenario identities or versions',()=>{
 assert.throws(()=>compareSavedAttempts(scenario,source('same'),source('same')),/INVALID_COMPARISON/);
 assert.throws(()=>compareSavedAttempts(scenario,source('left'),source('right',original.slice(0,1))),/ATTEMPT_NOT_FINISHED/);
 assert.throws(()=>compareSavedAttempts(scenario,source('left'),source('right',original,{scenarioVersion:2})),/COMPARISON_VERSION_MISMATCH/);
 assert.throws(()=>compareSavedAttempts(scenario,source('left'),source('right',original,{scenarioId:'another-case'})),/COMPARISON_VERSION_MISMATCH/);
 for(const revision of [-1,1.5,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>compareSavedAttempts(scenario,source('left',original,{revision}),source('right')),/INVALID_COMPARISON/);
});

test('input histories stay unchanged and response mutation cannot rewrite an attempt',()=>{
 const left=source('left'),right=source('right',alternative),before=JSON.stringify({scenario,left,right});
 const result=compareSavedAttempts(scenario,left,right);
 result.decisions[0].left.reason='Modified output';result.metrics[0].left=-999;result.assistance.left.independent=999;
 assert.equal(JSON.stringify({scenario,left,right}),before);
 const retry=compareSavedAttempts(scenario,left,right);
 assert.equal(retry.decisions[0].left.reason,original[0].reason);assert.equal(retry.assistance.left.independent,3);
});

test('idempotent command replays do not inflate comparison rows or assistance counts',()=>{
 const left=source('left'),right=source('right'),expected=compareSavedAttempts(scenario,left,right);
 const retried={...left,commands:[original[0],original[0],...original.slice(1)]};
 assert.deepEqual(compareSavedAttempts(scenario,retried,right),expected);
});

test('all completed path pairs produce only visited scenes and exact finite metric differences',()=>{
 const routes=[];
 function walk(commands){
  const state=replay(scenario,commands);
  if(state.finished){routes.push(commands);return;}
  for(const choice of scenario.nodes.find(n=>n.id===state.node).choices)walk([...commands,command(state.node,choice.id)]);
 }
 walk([]);assert.ok(routes.length>10);
 for(const a of routes)for(const b of routes){
  const result=compareSavedAttempts(scenario,source('left',a),source('right',b));
  const sa=replay(scenario,a),sb=replay(scenario,b),visited=new Set([...sa.events,...sb.events].map(e=>e.node));
  assert.equal(result.decisions.length,visited.size);
  for(const row of result.decisions){assert.ok(visited.has(row.node));assert.equal(row.left===null,!sa.events.some(e=>e.node===row.node));assert.equal(row.right===null,!sb.events.some(e=>e.node===row.node));}
  for(const row of result.metrics){assert.equal(row.difference,sb.metrics[row.metric]-sa.metrics[row.metric]);assert.ok(Number.isFinite(row.difference));}
  assert.equal(result.grantsIndependentEvidence,false);
 }
});

test('finite replay values cannot overflow into an invalid JSON metric difference',()=>{
 const extreme={id:'extreme',version:1,start:'start',initial:{value:0},nodes:[
  {id:'start',title:'Choose',choices:[{id:'low',label:'Low',next:'end',delta:{value:-1.6e308}},{id:'high',label:'High',next:'end',delta:{value:1.6e308}}]},
  {id:'end',title:'End',terminal:true,choices:[]},
 ]};
 const low={id:'left',revision:1,scenarioId:'extreme',scenarioVersion:1,commands:[command('start','low')]};
 const high={...low,id:'right',commands:[command('start','high')]};
 assert.throws(()=>compareSavedAttempts(extreme,low,high),/COMPARISON_OVERFLOW/);
});

test('comparison explicitly retains each decision order and reports separate reason and confidence changes',()=>{
 const changed=alternative.map(c=>({...c,confidence:25,reason:'Otra justificación con la misma ayuda declarada.'}));
 const result=compareSavedAttempts(scenario,source('left'),source('right',changed));
 assert.deepEqual(result.decisionOrder.left,original.map(c=>c.node));assert.deepEqual(result.decisionOrder.right,alternative.map(c=>c.node));
 const row=result.decisions.find(r=>r.node==='commitment');
 assert.equal(row.choiceChanged,false);assert.equal(row.assistanceChanged,false);assert.equal(row.reasonChanged,true);assert.equal(row.confidenceDifference,-40);
 const oneSide=result.decisions.find(r=>r.node==='findings');assert.equal(oneSide.reasonChanged,null);assert.equal(oneSide.confidenceDifference,null);
 for(const invalid of [null,{},source('x',original,{commands:null})])assert.throws(()=>compareSavedAttempts(scenario,invalid,source('right')),/INVALID_COMPARISON/);
});
