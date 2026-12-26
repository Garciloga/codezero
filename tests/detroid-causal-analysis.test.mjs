import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeObservedConsequences} from '../lib/detroid/causal-analysis.ts';
import {replay} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
const command=(node,choice,requestId=node)=>({node,choice,requestId,reason:'Verifico el impacto antes de tomar una decisión.',confidence:60,assistance:'independent'});
const original=[command('request','promise'),command('commitment','check'),command('review','recover')];

test('attribution of deferred consequences names the source decision and observed destination',()=>{
  const result=analyzeObservedConsequences(scenario,original);
  const deferred=result.observations.filter(observation=>observation.timing==='deferred');
  assert.deepEqual(deferred,[{timing:'deferred',cause:{sequence:1,node:'request',choice:'promise'},
    observed:{sequence:2,node:'review'},delta:{capacity:-25,risk:20,trust:-15},verification:'scenario_rule_replay'}]);
  assert.equal(result.steps[1].immediate.capacity,-5);
  assert.equal(result.steps.at(-1).cumulative.capacity,-35);
  assert.deepEqual(result.finalMetrics,replay(scenario,original).metrics);
  assert.equal(result.basis,'scenario_rule_replay');
  assert.equal(result.grantsIndependentEvidence,false);
});

test('unobserved effects and alternative routes never enter the causal projection',()=>{
  const commands=[command('request','investigate'),command('findings','training'),command('commitment','check'),command('review','maintain')];
  const result=analyzeObservedConsequences(scenario,commands);
  assert.equal(result.observations.filter(observation=>observation.timing==='deferred').length,0);
  assert.deepEqual(result.steps.map(step=>step.node),['request','findings','commitment','review']);
  for(const hidden of ['escalate','coordination','promise','pending','requestId'])assert.ok(!JSON.stringify(result).includes(`"${hidden}"`));
});

test('duplicate replay retries cannot duplicate a deferred causal link',()=>{
  const retried=[original[0],{...original[0]},...original.slice(1)];
  assert.deepEqual(analyzeObservedConsequences(scenario,retried),analyzeObservedConsequences(scenario,original));
});

test('unfinished attempts and invalid histories are rejected by the replay contract',()=>{
  assert.throws(()=>analyzeObservedConsequences(scenario,original.slice(0,2)),/ATTEMPT_NOT_FINISHED/);
  assert.throws(()=>analyzeObservedConsequences(scenario,[{...original[0],confidence:101}]),/INVALID_COMMAND/);
  assert.throws(()=>analyzeObservedConsequences(scenario,[original[0],{...original[0],reason:'A different reason is not idempotent.'}]),/IDEMPOTENCY_CONFLICT/);
});

test('analysis is deterministic and cannot mutate original scenario or history',()=>{
  const before=JSON.stringify({scenario,commands:original});
  const first=analyzeObservedConsequences(scenario,original);
  const second=analyzeObservedConsequences(scenario,structuredClone(original));
  assert.deepEqual(first,second);
  first.steps[0].immediate.trust=-999;
  first.observations[0].delta.trust=-999;
  assert.equal(JSON.stringify({scenario,commands:original}),before);
  assert.deepEqual(analyzeObservedConsequences(scenario,original),second);
});

test('every finished route has contiguous observations and finite cumulative metrics',()=>{
  let routes=0;
  function visit(commands){
    const state=replay(scenario,commands);
    if(state.finished){
      routes++;
      const report=analyzeObservedConsequences(scenario,commands);
      assert.equal(report.steps.length,state.events.length);
      assert.deepEqual(report.finalMetrics,state.metrics);
      assert.equal(report.observations.filter(e=>e.timing==='immediate').length,state.events.length);
      for(const step of report.steps){
        assert.deepEqual(step.cumulative,Object.fromEntries(Object.keys(scenario.initial).map(metric=>[metric,state.events[step.sequence-1].after[metric]-scenario.initial[metric]])));
      }
      for(const obs of report.observations){
        assert.ok(obs.cause.sequence<=obs.observed.sequence);
        assert.equal(obs.verification,'scenario_rule_replay');
      }
      return;
    }
    const node=scenario.nodes.find(scene=>scene.id===state.node);
    for(const choice of node.choices)visit([...commands,command(node.id,choice.id)]);
  }
  visit([]);assert.ok(routes>10);
});

test('finite replay steps reject a non-finite cumulative difference',()=>{
  const extreme={id:'large',version:1,start:'start',initial:{value:-1.6e308},nodes:[
    {id:'start',title:'Choose',choices:[{id:'plus',label:'Increase',next:'middle',delta:{value:1.6e308}}]},
    {id:'middle',title:'Continue',choices:[{id:'plus',label:'Increase',next:'end',delta:{value:1.6e308}}]},
    {id:'end',title:'End',terminal:true,choices:[]},
  ]};
  const commands=[command('start','plus'),command('middle','plus')];
  assert.deepEqual(replay(extreme,commands).metrics,{value:1.6e308});
  assert.throws(()=>analyzeObservedConsequences(extreme,commands),/CAUSAL_OVERFLOW/);
});
