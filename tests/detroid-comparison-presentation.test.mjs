import test from 'node:test';
import assert from 'node:assert/strict';
import {compareSavedAttempts} from '../lib/detroid/saved-comparison.ts';
import {presentSavedComparison} from '../lib/detroid/comparison-presentation.ts';
import {replay} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
const cmd=(node,choice,id=node,patch={})=>({node,choice,requestId:id,reason:'Información confidencial y justificación del participante.',confidence:66,assistance:'independent',...patch});
const original=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const alternative=[cmd('request','investigate','f1'),cmd('findings','training','f2'),cmd('commitment','check','f3'),cmd('review','maintain','f4')];
const a=(id,commands)=>({id,revision:commands.length,scenarioId:scenario.id,scenarioVersion:scenario.version,commands});
const projection=(left=original,right=alternative)=>presentSavedComparison(compareSavedAttempts(scenario,a('left',left),a('right',right)));

test('versioned comparison DTO preserves per-node presence and conservative claim flags',()=>{
 const view=projection();
 assert.equal(view.schemaVersion,1);assert.equal(view.kind,'saved_attempt_comparison_presentation');
 assert.deepEqual(view.summary,{sharedNodes:3,leftOnlyNodes:0,rightOnlyNodes:1,changedChoices:2,changedReasons:0,changedAssistance:0});
 assert.equal(view.outcomesAreSimulated,true);assert.equal(view.confidenceIsSelfReported,true);
 assert.equal(view.grantsIndependentEvidence,false);assert.equal(view.requiresReview,true);
 const row=view.nodes.find(row=>row.node==='commitment');
 assert.equal(row.differences.sequenceDelta,1);assert.equal(row.differences.choiceChanged,false);
 assert.equal(row.left.sequence,2);assert.equal(row.right.sequence,3);
});

test('free-text reasons and request IDs are omitted even when stored comparison carries them',()=>{
 const comparison=compareSavedAttempts(scenario,a('left',original),a('right',alternative));
 assert.equal(comparison.decisions[0].left.reason,original[0].reason);
 const wire=JSON.stringify(presentSavedComparison(comparison));
 assert.ok(!wire.includes('Información confidencial'));
 for(const forbidden of ['requestId','reason:', 'pending','rubric','certification','winner'])assert.ok(!wire.includes('"'+forbidden+'"'));
 assert.equal(JSON.parse(wire).reasonTextIncluded,false);
});

test('changed justification is represented as a boolean, never as participant text',()=>{
 const changed=original.map((command,i)=>({...command,requestId:'new'+i,reason:'Otro razonamiento con información privada del usuario.'}));
 const view=projection(original,changed);
 assert.equal(view.summary.changedReasons,3);
 assert.ok(view.nodes.every(row=>row.differences.reasonChanged===true));
 assert.ok(!JSON.stringify(view).includes('Otro razonamiento'));
});

test('absent nodes remain null and the DTO never includes unvisited graph nodes',()=>{
 const view=projection();const findings=view.nodes.find(row=>row.node==='findings');
 assert.equal(findings.presence,'right_only');assert.equal(findings.left,null);
 assert.equal(findings.consequences.left,null);assert.equal(findings.differences.confidenceDelta,null);
 assert.ok(!JSON.stringify(view).includes('coordination'));
});

test('deferred consequences remain attributed to visited source decisions',()=>{
 const view=projection();const initial=view.nodes.find(row=>row.node==='request');
 assert.deepEqual(initial.consequences.left.observedDeferred,[{observedSequence:2,node:'review',delta:{capacity:-25,risk:20,trust:-15}}]);
 assert.deepEqual(initial.consequences.right.observedDeferred,[]);
 assert.ok(initial.consequences.left.descriptiveSignals.includes('observed_deferred_effect'));
 assert.equal(view.causalBasis,'scenario_rule_replay');
});

test('an idempotent repeated command does not inflate projected differences',()=>{
 const repeated=[original[0],original[0],...original.slice(1)];
 const left={...a('left',original),commands:repeated};
 const x=presentSavedComparison(compareSavedAttempts(scenario,left,a('right',alternative)));
 assert.deepEqual(x,projection());
});

test('returned mutable DTO never modifies input comparisons or histories',()=>{
 const comparison=compareSavedAttempts(scenario,a('left',original),a('right',alternative));
 const before=JSON.stringify({comparison,scenario,original,alternative});
 const x=presentSavedComparison(comparison);x.nodes[0].left.label='corrupt';
 x.nodes[0].consequences.left.observedDeferred[0].delta.capacity=9999;
 x.assistance.left.independent=900;
 assert.equal(JSON.stringify({comparison,scenario,original,alternative}),before);
 assert.notDeepEqual(x,presentSavedComparison(comparison));
});

test('reject unsafe claimed result types and non-finite metric observations',()=>{
 const result=compareSavedAttempts(scenario,a('left',original),a('right',alternative));
 for(const bad of [null,{...result,kind:'other'},{...result,grantsIndependentEvidence:true},{...result,causalBasis:'empirical'}])
  assert.throws(()=>presentSavedComparison(bad),/INVALID_PRESENTATION_SOURCE/);
 const changed=structuredClone(result);changed.metrics[0].difference=Infinity;
 assert.throws(()=>presentSavedComparison(changed),/INVALID_PRESENTATION_METRIC/);
 const changed2=structuredClone(result);changed2.decisions[0].leftConsequences.immediate.trust=Infinity;
 assert.throws(()=>presentSavedComparison(changed2),/INVALID_PRESENTATION_METRIC/);
});

test('reject unbounded rows, metrics, or effect arrays before sending to UI',()=>{
 const result=compareSavedAttempts(scenario,a('left',original),a('right',alternative));
 const rows=structuredClone(result);rows.decisions=Array(1025).fill(result.decisions[0]);
 assert.throws(()=>presentSavedComparison(rows),/PRESENTATION_LIMIT/);
 const metrics=structuredClone(result);metrics.metrics=Array(129).fill(result.metrics[0]);
 assert.throws(()=>presentSavedComparison(metrics),/PRESENTATION_LIMIT/);
 const effects=structuredClone(result);effects.decisions[0].leftConsequences.observedDeferred=Array(4097).fill(result.decisions[0].leftConsequences.observedDeferred[0]);
 assert.throws(()=>presentSavedComparison(effects),/PRESENTATION_LIMIT/);
});

test('every reachable route pair serializes only observed decision rows with finite differences',()=>{
 const routes=[];function walk(commands){const state=replay(scenario,commands);
  if(state.finished){routes.push(commands);return;}
  for(const choice of scenario.nodes.find(node=>node.id===state.node).choices)walk([...commands,cmd(state.node,choice.id)]);
 }walk([]);assert.ok(routes.length>10);
 for(const left of routes)for(const right of routes){
  const view=projection(left,right);
  assert.equal(view.nodes.length,new Set([...replay(scenario,left).events,...replay(scenario,right).events].map(event=>event.node)).size);
  assert.deepEqual(JSON.parse(JSON.stringify(view)),view);
  assert.ok(view.metrics.every(metric=>Number.isFinite(metric.difference)));
 }
});

test('parallel presentation of the same authorized result stays deterministic and read-only',async()=>{
 const result=compareSavedAttempts(scenario,a('left',original),a('right',alternative));
 const snapshot=JSON.stringify(result);
 const outputs=await Promise.all(Array.from({length:24},async()=>presentSavedComparison(result)));
 assert.ok(outputs.every(x=>JSON.stringify(x)===JSON.stringify(outputs[0])));
 assert.equal(JSON.stringify(result),snapshot);
});
