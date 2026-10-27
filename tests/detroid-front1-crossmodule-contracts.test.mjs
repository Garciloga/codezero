import test from 'node:test';
import assert from 'node:assert/strict';
import {replay} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
import {compareSavedAttempts} from '../lib/detroid/saved-comparison.ts';
import {auditObservedCausality} from '../lib/detroid/causal-audit.ts';
import {presentExploration} from '../lib/detroid/exploration-presentation.ts';
import {presentSavedComparison} from '../lib/detroid/comparison-presentation.ts';
import {comparisonPresentationService} from '../lib/detroid/comparison-presentation-service.ts';

const cmd=(node,choice,requestId=node,extra={})=>({node,choice,requestId,reason:'RAZON_PRIVADA_42 Evalué datos, alcance y riesgos antes de decidir.',confidence:63,assistance:'independent',...extra});
const original=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const alt=[cmd('request','investigate','alt1'),cmd('findings','training','alt2'),cmd('commitment','check','alt3'),cmd('review','maintain','alt4')];
const wrap=(id,commands)=>({id,revision:commands.length,scenarioId:scenario.id,scenarioVersion:scenario.version,commands});
const entry=(id,commands,patch={})=>({id,ownerId:'owner',organizationId:null,company:'Empresa de prueba',...wrap(id,commands),...patch});
const actor={id:'owner',active:true};
const input={leftId:'left',rightId:'right',expectedLeftRevision:3,expectedRightRevision:4};
function fixture(){
 const rows=new Map([['left',entry('left',original)],['right',entry('right',alt)]]);
 let policy=true,readEnabled=true;
 let reads=0,mutation=()=>{};
 const deps={repository:{async read(id){reads++;mutation({id,reads,rows});return structuredClone(rows.get(id)??null);}},
   async access(){return {read:readEnabled,decide:false,configure:false};},
   async scenario(){return scenario;},
   async allowSavedComparison(){return policy;}};
 return {rows,deps,service:comparisonPresentationService(deps),revoke:()=>readEnabled=false,revokePolicy:()=>policy=false,mutate:fn=>mutation=fn};
}
function paths(){const out=[];function walk(commands){const state=replay(scenario,commands);if(state.finished){out.push(commands);return;}
 for(const choice of scenario.nodes.find(node=>node.id===state.node).choices)walk([...commands,cmd(state.node,choice.id)]);
}walk([]);return out;}

test('authorized service output, causal audit and replay share final metrics and metadata',async()=>{
 const f=fixture();const before=JSON.stringify([...f.rows.values()]);const dto=await f.service.compare(actor,input);
 const direct=presentSavedComparison(compareSavedAttempts(scenario,wrap('left',original),wrap('right',alt)));
 assert.deepEqual(dto,direct);
 for(const [side,commands] of [['left',original],['right',alt]]){
  const report=auditObservedCausality(scenario,commands);const final=replay(scenario,commands).metrics;
  assert.deepEqual(report.finalMetrics,final);
  for(const row of dto.metrics)assert.equal(row[side],final[row.metric]);
 }
 for(const row of dto.metrics)assert.equal(row.difference,row.right-row.left);
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});

test('presentation preserves observed branch alignment and unknown-as-null semantics',()=>{
 const dto=presentSavedComparison(compareSavedAttempts(scenario,wrap('left',original),wrap('right',alt)));
 const row=dto.nodes.find(row=>row.node==='findings');
 assert.equal(row.presence,'right_only');assert.equal(row.left,null);assert.equal(row.consequences.left,null);
 assert.equal(row.differences.confidenceDelta,null);
 const shared=dto.nodes.find(row=>row.node==='commitment');
 assert.equal(shared.differences.sequenceDelta,1);
 assert.equal(shared.differences.choiceChanged,false);
});

test('cross-module outputs are deterministic JSON and never export source reasons or unvisited scenes',async()=>{
 const f=fixture();const dto=await f.service.compare(actor,input);
 const audit=auditObservedCausality(scenario,original);
 const exploration=presentExploration(scenario,original,{forkSequence:1,commands:[alt[0]]},true);
 for(const output of [dto,audit,exploration]){
  assert.deepEqual(JSON.parse(JSON.stringify(output)),output);
  const json=JSON.stringify(output);
  for(const blocked of ['"requestId"','"pending"','"rubric"','"winner"'])assert.ok(!json.includes(blocked),blocked);
 }
 // The comparison and causal audit redact free text; authorized exploration
 // intentionally includes reasoning for visited decisions.
 assert.ok(!JSON.stringify(dto).includes('RAZON_PRIVADA_42'));
 assert.ok(!JSON.stringify(audit).includes('RAZON_PRIVADA_42'));
 assert.ok(JSON.stringify(exploration).includes('RAZON_PRIVADA_42')); 
 assert.ok(!JSON.stringify(exploration).includes('commitment'));
 assert.equal(exploration.outcomeDifferences,null);
});

test('exhaustive completed scenario routes reconcile audit, comparative metrics and DTO on both sides',()=>{
 const routes=paths();assert.ok(routes.length>10);
 for(const left of routes)for(const right of routes){
  const l=wrap('left',left),r=wrap('right',right);
  const result=presentSavedComparison(compareSavedAttempts(scenario,l,r));
  const a=auditObservedCausality(scenario,left),b=auditObservedCausality(scenario,right);
  assert.equal(result.schemaVersion,1);
  assert.equal(result.nodes.length,new Set([...a.steps,...b.steps].map(step=>step.node)).size);
  for(const metric of result.metrics){
   assert.equal(metric.left,a.finalMetrics[metric.metric]);
   assert.equal(metric.right,b.finalMetrics[metric.metric]);
   assert.equal(metric.difference,metric.right-metric.left);
  }
  assert.ok(!JSON.stringify(result).includes('RAZON_PRIVADA_42'));
 }
});

test('idempotent stored retry cannot inflate causal audit or comparison output',()=>{
 const retried=[original[0],{...original[0]},...original.slice(1)];
 const a=auditObservedCausality(scenario,original),b=auditObservedCausality(scenario,retried);
 assert.deepEqual(a,b);
 const x=presentSavedComparison(compareSavedAttempts(scenario,wrap('left',original),wrap('right',alt)));
 const y=presentSavedComparison(compareSavedAttempts(scenario,{...wrap('left',retried),revision:original.length},wrap('right',alt)));
 assert.deepEqual(x,y);
});

test('foreign and corporate attempts are denied before any projection',async()=>{
 for(const patch of [{ownerId:'intruder'},{organizationId:'enterprise'}]){
  const f=fixture();f.rows.set('right',{...f.rows.get('right'),...patch});
  await assert.rejects(f.service.compare(actor,input),/NOT_FOUND/);
 }
});

test('incomplete attempts, stale versions and stale revisions never return a DTO',async()=>{
 const incomplete=fixture();incomplete.rows.set('right',entry('right',alt.slice(0,1),{revision:4}));
 await assert.rejects(incomplete.service.compare(actor,input),/ATTEMPT_NOT_FINISHED/);
 const badVersion=fixture();badVersion.rows.set('right',{...badVersion.rows.get('right'),scenarioVersion:2});
 await assert.rejects(badVersion.service.compare(actor,input),/COMPARISON_VERSION_MISMATCH/);
 const stale=fixture();await assert.rejects(stale.service.compare(actor,{...input,expectedRightRevision:5}),/REVISION_CONFLICT/);
});

test('policy and read access revocation are denied at the service boundary',async()=>{
 const p=fixture();p.revokePolicy();await assert.rejects(p.service.compare(actor,input),/COMPARISON_FORBIDDEN/);
 const r=fixture();r.revoke();await assert.rejects(r.service.compare(actor,input),/NOT_FOUND/);
});

test('snapshot race between first and second reads is detected before projection',async()=>{
 const f=fixture();f.mutate(({id,reads,rows})=>{if(id==='right'&&reads===4)rows.set(id,{...rows.get(id),revision:5});});
 await assert.rejects(f.service.compare(actor,input),/REVISION_CONFLICT/);
});

test('24 concurrent compare calls and output mutation do not change repositories or each other',async()=>{
 const f=fixture(),stored=JSON.stringify([...f.rows.values()]);
 const outputs=await Promise.all(Array.from({length:24},()=>f.service.compare(actor,input)));
 assert.ok(outputs.every(o=>JSON.stringify(o)===JSON.stringify(outputs[0])));
 outputs[0].nodes[0].left.label='Changed response only';
 assert.notDeepEqual(outputs[0],outputs[1]);
 assert.equal(JSON.stringify([...f.rows.values()]),stored);
});

test('invalid transitions and idempotency collisions reject before any new artifact is emitted',()=>{
 const invalid=[cmd('request','invalid')];
 assert.throws(()=>auditObservedCausality(scenario,invalid),/INVALID_TRANSITION/);
 assert.throws(()=>compareSavedAttempts(scenario,wrap('left',invalid),wrap('right',alt)),/INVALID_TRANSITION/);
 const conflict=[original[0],{...original[0],confidence:10},...original.slice(1)];
 assert.throws(()=>auditObservedCausality(scenario,conflict),/IDEMPOTENCY_CONFLICT/);
});

test('post-attempt exploration outcome reconciles with comparator when alternative finishes',()=>{
 const branch=presentExploration(scenario,original,{forkSequence:1,commands:alt},true);
 const dto=presentSavedComparison(compareSavedAttempts(scenario,wrap('left',original),wrap('right',alt)));
 assert.equal(branch.status,'completed');
 for(const metric of dto.metrics){
  const e=branch.outcomeDifferences.find(x=>x.metric===metric.metric);
  assert.equal(e.difference,metric.difference);
  assert.equal(e.original,metric.left);
  assert.equal(e.alternative,metric.right);
 }
});
