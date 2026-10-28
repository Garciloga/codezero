import test from 'node:test';
import assert from 'node:assert/strict';
import {presentExploration} from '../lib/detroid/exploration-presentation.ts';
import {explore} from '../lib/detroid/retrospective.ts';
import {replay} from '../lib/detroid/engine.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
const cmd=(node,choice,requestId=node)=>({node,choice,requestId,reason:'Verifico los hechos antes de elegir una alternativa.',confidence:61,assistance:'independent'});
const original=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const alternative=[cmd('request','investigate','alt1'),cmd('findings','training','alt2'),cmd('commitment','check','alt3'),cmd('review','maintain','alt4')];

test('opening fork exposes only current node and choices, with no future route details',()=>{
 const view=presentExploration(scenario,original,{forkSequence:1,commands:[]},true);
 assert.equal(view.schemaVersion,1);
 assert.equal(view.status,'in_progress');
 assert.deepEqual(view.timeline.map(node=>node.id),['request']);
 assert.deepEqual(view.current.choices.map(choice=>choice.id),['investigate','promise','escalate']);
 assert.equal(view.outcomeDifferences,null);
 assert.deepEqual(Object.keys(view.current.choices[0]).sort(),['id','label']);
 const wire=JSON.stringify(view);
 for(const hidden of ['findings','coordination','commitment','review','close','later','pending','requestId'])assert.ok(!wire.includes('"'+hidden+'"'),hidden);
});

test('partial alternative shows only observed prefix and current options, no terminal comparison',()=>{
 const view=presentExploration(scenario,original,{forkSequence:1,commands:alternative.slice(0,1)},true);
 assert.deepEqual(view.timeline.map(node=>node.id),['request','findings']);
 assert.deepEqual(view.current.choices.map(choice=>choice.id),['ask','training']);
 assert.equal(view.outcomeDifferences,null);
 assert.deepEqual(view.edges,[{from:'request',to:'findings',sequence:1}]);
 assert.equal(view.timeline[0].decision.choice,'investigate');
 const wire=JSON.stringify(view);
 for(const hidden of ['coordination','commitment','review','close','pending','later'])assert.ok(!wire.includes('"'+hidden+'"'),hidden);
});

test('completed fork yields simulated metric changes without unseen nodes or certifications',()=>{
 const view=presentExploration(scenario,original,{forkSequence:1,commands:alternative},true);
 assert.equal(view.status,'completed');
 assert.equal(view.current.id,'close');
 assert.deepEqual(view.current.choices,[]);
 assert.deepEqual(view.timeline.map(node=>node.id),['request','findings','commitment','review','close']);
 assert.deepEqual(view.outcomeDifferences.find(metric=>metric.metric==='capacity'),{metric:'capacity',original:25,alternative:40,difference:15});
 assert.equal(view.requiresReview,true);
 assert.equal(view.grantsIndependentEvidence,false);
 assert.equal(view.outcomesAreSimulated,true);
 assert.equal(view.causalBasis,'scenario_rule_replay');
 for(const hidden of ['coordination','pending','rubric','certification','winner','requestId'])assert.ok(!JSON.stringify(view).includes('"'+hidden+'"'),hidden);
});

test('post-attempt exploration denies forbidden policy and incomplete originals',()=>{
 assert.throws(()=>presentExploration(scenario,original,{forkSequence:1,commands:[]},false),/EXPLORATION_FORBIDDEN/);
 assert.throws(()=>presentExploration(scenario,original.slice(0,1),{forkSequence:1,commands:[]},true),/ATTEMPT_NOT_FINISHED/);
});

test('invalid fork shape and malformed alternatives fail with controlled errors',()=>{
 for(const invalid of [null,undefined])assert.throws(()=>presentExploration(scenario,original,invalid,true),/INVALID_EXPLORATION/);
 for(const forkSequence of [0,4,-1,1.5,Number.MAX_SAFE_INTEGER+1])
  assert.throws(()=>presentExploration(scenario,original,{forkSequence,commands:[]},true),/INVALID_FORK/);
 for(const commands of [null,{},Array(7).fill(cmd('request','investigate','unique')),[null]])
  assert.throws(()=>presentExploration(scenario,original,{forkSequence:1,commands},true),/INVALID_EXPLORATION/);
});

test('unchanged fork, reused original id and stale branches fail closed',()=>{
 assert.throws(()=>presentExploration(scenario,original,{forkSequence:1,commands:[cmd('request','promise','different')]},true),/UNCHANGED_FORK/);
 assert.throws(()=>presentExploration(scenario,original,{forkSequence:1,commands:[cmd('request','investigate','request')]},true),/EXPLORATION_REQUEST_REUSED/);
 assert.throws(()=>presentExploration(scenario,original,{forkSequence:1,commands:[cmd('review','maintain','new')]},true),/STALE_DECISION/);
});

test('overflowing differences between individually finite states are rejected',()=>{
 const extreme={id:'large-difference',version:1,start:'choose',initial:{value:0},nodes:[
  {id:'choose',title:'Decision',choices:[{id:'low',label:'Low',next:'finish',delta:{value:-1.6e308}},{id:'high',label:'High',next:'finish',delta:{value:1.6e308}}]},
  {id:'finish',title:'Finished',terminal:true,choices:[]},
 ]};
 const low=[cmd('choose','low','base')],high=[cmd('choose','high','alt')];
 assert.equal(replay(extreme,low).finished,true);
 assert.equal(replay(extreme,high).finished,true);
 assert.throws(()=>explore(extreme,low,{forkSequence:1,commands:high},true),/EXPLORATION_OVERFLOW/);
 assert.throws(()=>presentExploration(extreme,low,{forkSequence:1,commands:high},true),/EXPLORATION_OVERFLOW/);
});

test('idempotent retries of the original preserve the same explored presentation',()=>{
 const retry=[original[0],{...original[0]},...original.slice(1)];
 const a=presentExploration(scenario,original,{forkSequence:1,commands:alternative},true);
 assert.deepEqual(presentExploration(scenario,retry,{forkSequence:1,commands:alternative},true),a);
});

test('presentation output is JSON-serializable and mutations do not alter original or scenario',()=>{
 const before=JSON.stringify({scenario,original,alternative});
 const first=presentExploration(scenario,original,{forkSequence:1,commands:alternative},true);
 const serial=JSON.parse(JSON.stringify(first));
 assert.deepEqual(serial,first);
 first.timeline[0].decision.after.trust=-10000;
 first.outcomeDifferences[0].difference=999999;
 const second=presentExploration(scenario,original,{forkSequence:1,commands:alternative},true);
 assert.notDeepEqual(first,second);
 assert.equal(JSON.stringify({scenario,original,alternative}),before);
});

test('concurrent read-only projections are equal and the original scenario remains unchanged',async()=>{
 const before=JSON.stringify({scenario,original});
 const results=await Promise.all(Array.from({length:12},async()=>presentExploration(scenario,original,{forkSequence:1,commands:alternative},true)));
 assert.ok(results.every(x=>JSON.stringify(x)===JSON.stringify(results[0])));
 assert.equal(JSON.stringify({scenario,original}),before);
});
