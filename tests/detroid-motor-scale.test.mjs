import test from 'node:test';
import assert from 'node:assert/strict';
import {replay,decide} from '../lib/detroid/engine.ts';
import {explore,journey} from '../lib/detroid/retrospective.ts';
import {analyzeObservedConsequences} from '../lib/detroid/causal-analysis.ts';
import {auditObservedCausality} from '../lib/detroid/causal-audit.ts';
import {compareSavedAttempts} from '../lib/detroid/saved-comparison.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';

// Synthetic linear DAG: two choices per node; optional deferred effects that
// either fire two steps later or accumulate until the terminal node.
function chain(n,{metrics=4,deferredFar=false}={}){
 const keys=[...Array(metrics)].map((_,i)=>'m'+i),initial=Object.fromEntries(keys.map(k=>[k,100]));
 const nodes=[];
 for(let i=0;i<n;i++){
  const d=Object.fromEntries(keys.map((k,j)=>[k,(i+j)%3-1]));
  const later=deferredFar?[{at:'n'+n,delta:{m0:1}}]:(i+2<=n?[{at:'n'+(i+2),delta:{m1:1}}]:[]);
  nodes.push({id:'n'+i,title:'Paso '+i,choices:[{id:'a',label:'Opción A',next:'n'+(i+1),delta:d,later},{id:'b',label:'Opción B',next:'n'+(i+1),delta:{m0:-1}}]});
 }
 nodes.push({id:'n'+n,title:'Fin',terminal:true,choices:[]});
 return {id:'bench',version:1,start:'n0',initial,nodes};
}
const cmds=(n,pick=()=>'a',prefix='r')=>[...Array(n)].map((_,i)=>({requestId:prefix+i,node:'n'+i,choice:pick(i),reason:'Razonamiento de prueba suficiente.',confidence:50,assistance:'independent'}));

// Reference: the pre-optimization exploration loop (full replay per command),
// producing the same {journey, comparison} projection the public DTO carries.
function referenceExplore(scenario,original,input){
 const base=replay(scenario,original);
 const clean=e=>({requestId:e.requestId,node:e.node,choice:e.choice,reason:e.reason,confidence:e.confidence,assistance:e.assistance});
 const commands=base.events.slice(0,input.forkSequence-1).map(clean);
 let state=replay(scenario,commands);
 for(const c of input.commands){state=decide(scenario,commands,c);commands.push(clean(c));}
 const comparison=state.finished?Object.keys(base.metrics).map(metric=>({metric,original:base.metrics[metric],alternative:state.metrics[metric],difference:state.metrics[metric]-base.metrics[metric]})):null;
 return {journey:journey(scenario,commands),comparison};
}
const same=(got,ref)=>{assert.equal(JSON.stringify(got.journey),JSON.stringify(ref.journey));assert.deepEqual(got.comparison,ref.comparison);};

test('incremental exploration equals the full-replay reference on FIRST_CHAPTER forks',()=>{
 const original=[['request','promise'],['commitment','check'],['review','recover']].map(([node,choice],i)=>({requestId:'o'+i,node,choice,reason:'Reflexión original del intento.',confidence:60,assistance:'independent'}));
 const alts=[{forkSequence:1,path:[['request','investigate'],['findings','ask'],['coordination','scope'],['commitment','expand'],['review','maintain']]},
  {forkSequence:1,path:[['request','escalate'],['coordination','discount']]},
  {forkSequence:2,path:[['commitment','expand'],['review','maintain']]},
  {forkSequence:3,path:[['review','maintain']]}];
 for(const {forkSequence,path} of alts){
  const input={forkSequence,commands:path.map(([node,choice],i)=>({node,choice,requestId:'x'+i,reason:'Alternativa explorada con motivo.',confidence:40,assistance:'guided'}))};
  same(explore(FIRST_CHAPTER,original,input,true),referenceExplore(FIRST_CHAPTER,original,input));
 }
});

test('incremental exploration equals reference on long synthetic paths, partial and complete',()=>{
 for(const far of [false,true]){
  const n=120,s=chain(n,{deferredFar:far}),original=cmds(n);
  for(const fork of [1,37,n])for(const take of [1,25,Infinity]){
   const all=cmds(n,i=>i===fork-1?'b':(i%3?'a':'b'),'x').slice(fork-1);
   const input={forkSequence:fork,commands:all.slice(0,take)};
   const got=explore(s,original,input,true);
   same(got,referenceExplore(s,original,input));
   assert.equal(got.comparison===null,take<all.length);
  }
 }
});

test('exploration still enforces stale, reused and idempotency rules incrementally',()=>{
 const n=10,s=chain(n),original=cmds(n);
 const x=cmds(n,i=>i===0?'b':'a','x');
 assert.throws(()=>explore(s,original,{forkSequence:1,commands:[x[0],{...x[2]}]},true),/STALE_DECISION/);
 assert.throws(()=>explore(s,original,{forkSequence:1,commands:[{...x[0],requestId:'r0'}]},true),/EXPLORATION_REQUEST_REUSED/);
 assert.throws(()=>explore(s,original,{forkSequence:1,commands:[x[0],x[0]]},true),/EXPLORATION_REQUEST_REUSED/);
 assert.throws(()=>explore(s,original,{forkSequence:1,commands:[{...x[0],choice:'zz'}]},true),/INVALID_TRANSITION/);
 assert.throws(()=>explore(s,original,{forkSequence:1,commands:[...x,{...x[0],requestId:'extra',node:'n'+n}]},true),/STALE_DECISION|TOO_MANY_COMMANDS/);
});

// Budgets are ~10x above measured times on the dev container so they catch
// quadratic regressions (explore took 6–10 s at n=1024 before this block)
// without being flaky on slower CI machines.
test('server-side operations stay within budget at the 1024-command audit limit',()=>{
 for(const far of [false,true]){
  const n=1024,s=chain(n,{deferredFar:far}),c=cmds(n),c2=cmds(n,i=>i%2?'a':'b');
  const L={id:'l',revision:1,scenarioId:'bench',scenarioVersion:1,commands:c},R={id:'r',revision:1,scenarioId:'bench',scenarioVersion:1,commands:c2};
  const x=cmds(n,i=>i===0?'b':'a','x');
  const budget=(label,ms,fn)=>{const t=performance.now();fn();const took=performance.now()-t;assert.ok(took<ms,`${label} took ${took.toFixed(0)} ms (budget ${ms})`);};
  budget('replay',1500,()=>replay(s,c));
  budget('analysis',1500,()=>analyzeObservedConsequences(s,c));
  budget('audit',2000,()=>auditObservedCausality(s,c));
  budget('comparison',2000,()=>compareSavedAttempts(s,L,R));
  budget('explore',2000,()=>explore(s,c,{forkSequence:1,commands:x},true));
 }
});

test('maximum scenario size (5000 nodes) replays within budget without stack overflow',()=>{
 const n=4999,s=chain(n,{deferredFar:true});
 const t=performance.now();const st=replay(s,cmds(n));
 assert.equal(st.finished,true);assert.ok(performance.now()-t<6000);
});

test('advance is step-for-step identical to decide and rejects foreign states',async()=>{
 const {advance}=await import('../lib/detroid/engine.ts');
 const n=40,s=chain(n,{deferredFar:true}),c=cmds(n,i=>i%2?'a':'b');
 let state=replay(s,[]);
 for(let i=0;i<n;i++){
  const viaDecide=decide(s,c.slice(0,i),c[i]);state=advance(s,state,c[i]);
  assert.equal(JSON.stringify(state),JSON.stringify(viaDecide));
 }
 assert.equal(advance(s,state,c[n-1]),state,'idempotent retry returns same state');
 assert.throws(()=>advance(FIRST_CHAPTER,replay(s,[]),c[0]),/STATE_SCENARIO_MISMATCH/);
 assert.throws(()=>advance({...s,version:2},replay(s,[]),c[0]),/STATE_SCENARIO_MISMATCH/);
 assert.throws(()=>advance(s,state,{...c[0],requestId:'new'}),/STALE_DECISION/);
});
