import test from 'node:test';
import assert from 'node:assert/strict';
import {auditObservedCausality} from '../lib/detroid/causal-audit.ts';
import {replay} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
const cmd=(node,choice,id=node)=>({node,choice,requestId:id,reason:'Reviso los datos relevantes y las consecuencias.',confidence:65,assistance:'independent'});
const original=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const alt=[cmd('request','investigate'),cmd('findings','training'),cmd('commitment','check'),cmd('review','maintain')];

test('observed causal ledger reconciles immediate and delayed effects at exact replay steps',()=>{
 const audit=auditObservedCausality(scenario,original);
 assert.equal(audit.consistency,'exact_replay');
 assert.deepEqual(audit.steps.at(-1).after,replay(scenario,original).metrics);
 const second=audit.steps[1];
 assert.equal(second.appliedEffects[0].timing,'immediate');
 assert.equal(second.appliedEffects[1].timing,'deferred');
 assert.equal(second.appliedEffects[1].source.sequence,1);
 assert.equal(second.appliedEffects[1].observedSequence,2);
 assert.equal(second.observedChange.capacity,-30);
 assert.deepEqual(audit.sources[0].observedAt,[1,2]);
 assert.equal(audit.sources[0].effectCount,2);
 assert.equal(audit.grantsIndependentEvidence,false);
});

test('several simultaneous deferred causes reconcile in the same engine order',()=>{
 const custom={id:'two-causes',version:1,start:'start',initial:{cash:100,risk:0},nodes:[
  {id:'start',title:'Start',choices:[{id:'a',label:'A',next:'second',delta:{cash:-5},later:[{at:'review',delta:{cash:-20,risk:3}}]}]},
  {id:'second',title:'Second',choices:[{id:'b',label:'B',next:'review',delta:{risk:2},later:[{at:'review',delta:{cash:10}}]}]},
  {id:'review',title:'Review',choices:[{id:'done',label:'Done',next:'end',delta:{risk:-1}}]},
  {id:'end',title:'End',terminal:true,choices:[]},
 ]};
 const commands=[cmd('start','a'),cmd('second','b'),cmd('review','done')];
 const audit=auditObservedCausality(custom,commands);
 const observed=audit.steps[1].appliedEffects;
 assert.deepEqual(observed.map(x=>[x.timing,x.source.sequence]),[['immediate',2],['deferred',1],['deferred',2]]);
 assert.deepEqual(audit.steps[1].after,{cash:85,risk:5});
 assert.deepEqual(audit.sources[0].observedAt,[1,2]);
 assert.deepEqual(audit.sources[1].observedAt,[2]);
});

test('future untriggered effects and unvisited alternatives are not disclosed',()=>{
 const audit=auditObservedCausality(scenario,alt);
 assert.equal(audit.steps.filter(x=>x.appliedEffects.some(e=>e.timing==='deferred')).length,0);
 assert.deepEqual(audit.steps.map(x=>x.node),['request','findings','commitment','review']);
 for(const hidden of ['pending','promise','escalate','coordination','requestId','rubric'])
  assert.ok(!JSON.stringify(audit).includes('"'+hidden+'"'),hidden);
});

test('retries do not create extra causes and response mutations cannot touch saved inputs',()=>{
 const before=JSON.stringify({scenario,original});
 const expected=auditObservedCausality(scenario,original);
 const retried=[original[0],{...original[0]},...original.slice(1)];
 assert.deepEqual(auditObservedCausality(scenario,retried),expected);
 expected.steps[0].before.trust=0;
 expected.steps[0].appliedEffects[0].declaredDelta.trust=0;
 assert.equal(JSON.stringify({scenario,original}),before);
 assert.notEqual(auditObservedCausality(scenario,original).steps[0].before.trust,0);
});

test('unfinished/invalid command histories fail without presenting partial causal evidence',()=>{
 assert.throws(()=>auditObservedCausality(scenario,original.slice(0,2)),/ATTEMPT_NOT_FINISHED/);
 assert.throws(()=>auditObservedCausality(scenario,[{...original[0],confidence:101}]),/INVALID_COMMAND/);
 assert.throws(()=>auditObservedCausality(scenario,{}),/CAUSAL_AUDIT_LIMIT/);
});

test('large bounded views reject inputs before replay, without server writes',()=>{
 const tooMany=Array(1025).fill(original[0]);
 assert.throws(()=>auditObservedCausality(scenario,tooMany),/CAUSAL_AUDIT_LIMIT/);
 const manyMetrics={id:'large-metrics',version:1,start:'end',initial:Object.fromEntries(Array.from({length:65537},(_,i)=>['m'+i,0])),nodes:[{id:'end',title:'Done',terminal:true,choices:[]}]};
 assert.throws(()=>auditObservedCausality(manyMetrics,[]),/CAUSAL_AUDIT_LIMIT/);
});

test('finite states that make non-finite displayed deltas fail closed',()=>{
 const extreme={id:'extreme',version:1,start:'start',initial:{value:-1.6e308},nodes:[
  {id:'start',title:'Start',choices:[{id:'rise',label:'Rise',next:'middle',delta:{value:1.6e308}}]},
  {id:'middle',title:'Middle',choices:[{id:'rise',label:'Rise',next:'finish',delta:{value:1.6e308}}]},
  {id:'finish',title:'End',terminal:true,choices:[]},
 ]};
 const history=[cmd('start','rise'),cmd('middle','rise')];
 assert.deepEqual(replay(extreme,history).metrics,{value:1.6e308});
 assert.throws(()=>auditObservedCausality(extreme,history),/CAUSAL_OVERFLOW|CAUSAL_AUDIT_OVERFLOW/);
});

test('all finished first-chapter paths pass exact audits without numerical drift',()=>{
 let count=0;
 const walk=commands=>{
  const state=replay(scenario,commands);
  if(state.finished){
   count++;
   const report=auditObservedCausality(scenario,commands);
   assert.deepEqual(report.finalMetrics,state.metrics);
   assert.equal(report.steps.length,state.events.length);
   for(const step of report.steps){
    const event=state.events[step.sequence-1];
    assert.deepEqual(step.before,event.before);
    assert.deepEqual(step.after,event.after);
   }
   return;
  }
  for(const choice of scenario.nodes.find(x=>x.id===state.node).choices)walk([...commands,cmd(state.node,choice.id)]);
 };
 walk([]);assert.ok(count>10);
});

test('independent read-only audits are deterministic under parallel calls',async()=>{
 const before=JSON.stringify({scenario,original});
 const audits=await Promise.all(Array.from({length:16},async()=>auditObservedCausality(scenario,original)));
 assert.ok(audits.every(x=>JSON.stringify(x)===JSON.stringify(audits[0])));
 assert.equal(JSON.stringify({scenario,original}),before);
});
