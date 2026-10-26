import test from 'node:test';
import assert from 'node:assert/strict';
import {journey,debrief,explore} from '../lib/detroid/retrospective.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
import {replay} from '../lib/detroid/engine.ts';
const command=(node,choice,requestId=node)=>({node,choice,requestId,reason:'Reviso las evidencias antes de decidir.',confidence:65,assistance:'independent'});
const original=[command('request','promise'),command('commitment','check'),command('review','recover')];

test('active journey contains only known nodes, taken edges and current choice labels',()=>{
 const path=journey(scenario,[original[0]]);
 assert.deepEqual(path.nodes.map(node=>node.id),['request','commitment']);
 assert.deepEqual(path.edges,[{from:'request',to:'commitment',sequence:1}]);
 assert.equal(path.nodes[1].status,'current');
 assert.deepEqual(path.choices.map(choice=>Object.keys(choice).sort()),[['id','label'],['id','label']]);
 const wire=JSON.stringify(path);
 for(const secret of ['findings','coordination','review','close','later','pending'])assert.ok(!wire.includes(secret),secret);
 assert.deepEqual(path.nodes[0].decision.effects,[]);
});
test('unstarted projection gives only initial scene; completed path does not reveal unvisited nodes',()=>{
 assert.equal(journey(scenario,[]).nodes.length,1);
 const path=journey(scenario,original);
 assert.equal(path.finished,true);assert.equal(path.nodes.at(-1).status,'completed');
 assert.deepEqual(path.choices,[]);
 assert.ok(!JSON.stringify(path).includes('findings'));
});
test('observed delayed effect resolves to its causal decision and is counted once',()=>{
 const result=debrief(scenario,original);
 assert.deepEqual(result.observedEffects,[{key:'1-0',causeSequence:1,observedSequence:2,delta:{capacity:-25,risk:20,trust:-15}}]);
 assert.equal(result.decisions[1].decision.effects[0].causeSequence,1);
 assert.equal(result.requiresReview,true);assert.equal(result.assistance.independent,3);
 assert.deepEqual(result.metrics.find(metric=>metric.metric==='capacity'),{metric:'capacity',before:60,after:25,change:-35});
 assert.throws(()=>debrief(scenario,original.slice(0,2)),/ATTEMPT_NOT_FINISHED/);
});
test('post-attempt branch exposes authorized fork options and preserves the original',()=>{
 const saved=structuredClone(original),before=replay(scenario,original);
 const preview=explore(scenario,original,{forkSequence:1,commands:[]},true);
 assert.deepEqual(preview.journey.choices.map(choice=>choice.id),['investigate','promise','escalate']);
 assert.equal(preview.comparison,null);
 const alternative=[command('request','investigate','alt1'),command('findings','training','alt2'),command('commitment','check','alt3'),command('review','maintain','alt4')];
 const result=explore(scenario,original,{forkSequence:1,commands:alternative},true);
 assert.equal(result.kind,'exploration');assert.equal(result.grantsIndependentEvidence,false);
 assert.equal(result.journey.finished,true);
 assert.deepEqual(result.comparison.find(metric=>metric.metric==='capacity'),{metric:'capacity',original:25,alternative:40,difference:15});
 assert.deepEqual(original,saved);assert.deepEqual(replay(scenario,original),before);
 result.journey.nodes[0].decision.before.trust=-100;
 assert.deepEqual(replay(scenario,original),before);
});
test('fork retains original prefix and rejects altered, stale or reused decisions',()=>{
 const result=explore(scenario,original,{forkSequence:2,commands:[command('commitment','expand','alt1')]},true);
 assert.equal(result.journey.nodes[0].decision.choice,'promise');assert.equal(result.comparison,null);
 assert.throws(()=>explore(scenario,original,{forkSequence:0,commands:[]},true),/INVALID_FORK/);
 assert.throws(()=>explore(scenario,original,{forkSequence:4,commands:[]},true),/INVALID_FORK/);
 assert.throws(()=>explore(scenario,original,{forkSequence:1,commands:[original[0]]},true),/EXPLORATION_REQUEST_REUSED/);
 assert.throws(()=>explore(scenario,original,{forkSequence:1,commands:[command('request','promise','alt')]},true),/UNCHANGED_FORK/);
 assert.throws(()=>explore(scenario,original,{forkSequence:1,commands:[command('review','maintain','alt')]},true),/STALE_DECISION/);
});
test('exploration requires both completion and explicit trusted policy',()=>{
 assert.throws(()=>explore(scenario,original,{forkSequence:1,commands:[]},false),/EXPLORATION_FORBIDDEN/);
 assert.throws(()=>explore(scenario,original.slice(0,1),{forkSequence:1,commands:[]},true),/ATTEMPT_NOT_FINISHED/);
});
test('all reachable paths yield a consistent authorized journey and causal debrief',()=>{
 function walk(commands){
  const state=replay(scenario,commands),path=journey(scenario,commands);
  assert.equal(path.nodes.length,state.events.length+1);assert.equal(path.edges.length,state.events.length);
  assert.equal(path.current,state.node);
  if(state.finished){assert.equal(debrief(scenario,commands).decisions.length,state.events.length);return;}
  for(const choice of path.choices)walk([...commands,command(state.node,choice.id)]);
 }
 walk([]);
});
