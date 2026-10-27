import test from 'node:test';
import assert from 'node:assert/strict';
import {compareSavedAttempts} from '../lib/detroid/saved-comparison.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
import {replay} from '../lib/detroid/engine.ts';
const cmd=(node,choice,patch={})=>({node,choice,requestId:node,reason:'Analizo capacidad y riesgos antes de elegir una vía.',confidence:60,assistance:'independent',...patch});
const original=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const alternative=[cmd('request','investigate'),cmd('findings','training'),cmd('commitment','check'),cmd('review','maintain')];
const saved=(id,commands=original,revision=commands.length)=>({id,commands,revision,scenarioId:scenario.id,scenarioVersion:scenario.version});

test('different branch sequences preserve own order and mark presence without assuming unknown choices',()=>{
 const result=compareSavedAttempts(scenario,saved('a'),saved('b',alternative));
 const commitment=result.decisions.find(row=>row.node==='commitment');
 assert.equal(commitment.presence,'both');
 assert.equal(commitment.sequenceDifference,1);
 assert.equal(commitment.choiceChanged,false);
 assert.equal(commitment.confidenceDifference,0);
 const findings=result.decisions.find(row=>row.node==='findings');
 assert.equal(findings.presence,'right_only');
 assert.equal(findings.reasonChanged,null);
 assert.equal(findings.confidenceDifference,null);
 assert.equal(findings.leftConsequences,null);
 assert.equal(findings.rightConsequences.immediate.capacity,-10);
});

test('declared confidence, textual justification and assistance are independent observations',()=>{
 const changed=original.map(command=>({...command,requestId:'new-'+command.requestId,reason:'Solicité orientación para revisar impacto y costos.',confidence:25,assistance:'guided'}));
 const result=compareSavedAttempts(scenario,saved('a'),saved('b',changed));
 assert.ok(result.decisions.every(row=>row.reasonChanged===true&&row.confidenceDifference===-35&&row.assistanceChanged===true));
 assert.equal(result.confidenceIsSelfReported,true);
 assert.equal(result.outcomesAreSimulated,true);
 assert.ok(!Object.hasOwn(result,'winner'));
 assert.deepEqual(result.metrics.map(({difference})=>difference),[0,0,0,0]);
});

test('the original decision receives its observed deferred consequences without exposing pending future effects',()=>{
 const result=compareSavedAttempts(scenario,saved('a'),saved('b',alternative));
 const request=result.decisions.find(row=>row.node==='request');
 assert.deepEqual(request.leftConsequences.observedDeferred,[{observedSequence:2,node:'review',delta:{capacity:-25,risk:20,trust:-15}}]);
 assert.deepEqual(request.rightConsequences.observedDeferred,[]);
 assert.ok(request.leftConsequences.descriptiveSignals.includes('observed_deferred_effect'));
 assert.ok(request.leftConsequences.descriptiveSignals.includes('mixed_signed_effects'));
 assert.equal(result.causalBasis,'scenario_rule_replay');
 assert.equal(result.grantsIndependentEvidence,false);
 for(const field of ['pending','requestId','future','certification','winner'])assert.ok(!JSON.stringify(result).includes('"'+field+'"'));
});

test('retries are idempotent and responses are detached from stored histories',()=>{
 const a=saved('a'),b=saved('b',alternative),before=JSON.stringify({a,b});
 const expected=compareSavedAttempts(scenario,a,b);
 const again=compareSavedAttempts(scenario,{...a,commands:[original[0],original[0],...original.slice(1)]},b);
 assert.deepEqual(again,expected);
 expected.decisions[0].leftConsequences.immediate.trust=-1000;
 assert.equal(JSON.stringify({a,b}),before);
 assert.deepEqual(compareSavedAttempts(scenario,a,b),again);
});

test('different cases, versions, incomplete and same attempts are not comparable',()=>{
 assert.throws(()=>compareSavedAttempts(scenario,saved('a'),saved('a')),/INVALID_COMPARISON/);
 assert.throws(()=>compareSavedAttempts(scenario,saved('a'),{...saved('b'),scenarioVersion:2}),/COMPARISON_VERSION_MISMATCH/);
 assert.throws(()=>compareSavedAttempts(scenario,saved('a'),{...saved('b'),scenarioId:'other'}),/COMPARISON_VERSION_MISMATCH/);
 assert.throws(()=>compareSavedAttempts(scenario,saved('a'),saved('b',original.slice(0,1))),/ATTEMPT_NOT_FINISHED/);
});

test('all route pairs show only observed nodes, and cumulative values match deterministic replay',()=>{
 const routes=[];
 function walk(commands){const state=replay(scenario,commands);if(state.finished){routes.push(commands);return;}
  for(const choice of scenario.nodes.find(node=>node.id===state.node).choices)walk([...commands,cmd(state.node,choice.id)]);
 }
 walk([]);assert.ok(routes.length>10);
 for(const left of routes)for(const right of routes){
  const result=compareSavedAttempts(scenario,saved('a',left),saved('b',right));
  const a=replay(scenario,left),b=replay(scenario,right);
  const seen=new Set([...a.events,...b.events].map(e=>e.node));
  assert.equal(result.decisions.length,seen.size);
  for(const row of result.decisions){
   assert.ok(seen.has(row.node));
   for(const [side,state] of [['left',a],['right',b]]){
    const decision=state.events.find(e=>e.node===row.node);
    const consequences=row[side+'Consequences'];
    assert.equal(consequences===null,!decision);
    if(decision)for(const metric of Object.keys(scenario.initial))
     assert.equal(consequences.cumulativeFromInitial[metric],decision.after[metric]-scenario.initial[metric]);
   }
  }
 }
});
