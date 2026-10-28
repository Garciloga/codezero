import test from 'node:test';
import assert from 'node:assert/strict';
import {validComparison,comparisonPage,COMPARISON_PAGE_SIZE} from './comparison-projection.ts';

const ref=(id,revision)=>({id,revision});
const side=(sequence,choice,assistance='independent')=>({
 sequence,choice,label:'Choice '+choice,confidenceDeclared:65,assistance
});
const diff=(choiceChanged,assistanceChanged,reasonChanged)=>({
 choiceChanged,assistanceChanged,reasonChanged,confidenceDelta:choiceChanged===null?null:0,sequenceDelta:choiceChanged===null?null:0
});
const effects={left:null,right:null};
const row=(node,left,right,differences)=>({
 node,title:node,presence:left&&right?'both':left?'left_only':'right_only',
 left,right,differences,consequences:structuredClone(effects)
});
const fixture=()=>({
 schemaVersion:1,kind:'saved_attempt_comparison_presentation',scenario:'chapter-01',version:1,
 left:ref('left',2),right:ref('right',4),
 basis:'same_scenario_version',causalBasis:'scenario_rule_replay',
 outcomesAreSimulated:true,confidenceIsSelfReported:true,requiresReview:true,
 grantsIndependentEvidence:false,reasonTextIncluded:false,
 summary:{sharedNodes:1,leftOnlyNodes:1,rightOnlyNodes:1,
  changedChoices:1,changedReasons:1,changedAssistance:1},
 nodes:[
  row('intro',side(1,'a'),side(1,'b','guided'),diff(true,true,true)),
  row('fork',side(2,'c'),null,diff(null,null,null)),
  row('other',null,side(2,'d'),diff(null,null,null))
 ],
 metrics:[{metric:'trust',left:10,right:15,difference:5},{metric:'risk',left:20,right:12,difference:-8}],
 assistance:{left:{guided:0,independent:2},right:{guided:1,independent:2}}
});
test('only the private server redacted comparison is renderable',()=>{
 assert.equal(validComparison(fixture()),true);
 const raw={...fixture(),kind:'saved_attempt_comparison',reasonTextIncluded:undefined};
 assert.equal(validComparison(raw),false);
});
test('free-text reasons or request IDs cannot reenter UI data',()=>{
 for(const bad of [
  x=>{x.nodes[0].left.reason='private notes'},
  x=>{x.nodes[0].right.requestId='request-secret'},
  x=>{x.nodes[0].reason='private summary'},
 ]){const x=fixture();bad(x);assert.equal(validComparison(x),false)}
});
test('rejects invalid request identity, authorization labels and schema',()=>{
 for(const patch of [
  {right:ref('left',4)},{left:ref('left',-1)},{grantsIndependentEvidence:true},
  {requiresReview:false},{reasonTextIncluded:true},{basis:'cross_version'},
  {schemaVersion:2},{version:0},{outcomesAreSimulated:false}
 ])assert.equal(validComparison({...fixture(),...patch}),false);
});
test('absent sides are not interpreted as changed decisions',()=>{
 const x=fixture();assert.equal(x.nodes[1].right,null);
 x.nodes[1].differences.choiceChanged=true;assert.equal(validComparison(x),false);
});
test('flags, summary counts, assistance and confidence stay consistent',()=>{
 for(const modify of [
  x=>{x.nodes[0].differences.choiceChanged=false},
  x=>{x.nodes[0].right.confidenceDeclared=101},
  x=>{x.nodes[0].left.assistance='manager'},
  x=>{x.nodes.push({...x.nodes[0]})},
  x=>{x.summary.changedReasons=0},
  x=>{x.nodes[0].presence='left_only'},
  x=>{x.assistance.left.guided=-1},
 ]){const x=fixture();modify(x);assert.equal(validComparison(x),false)}
});
test('metric differences must be finite and arithmetically consistent',()=>{
 for(const diff of [Infinity,999,NaN]){
  const x=fixture();x.metrics[0].difference=diff;assert.equal(validComparison(x),false);
 }
});
test('paginate stable bounded pages without giant renders',()=>{
 const rows=Array.from({length:31},(_,index)=>({...fixture().nodes[0],node:'n'+index}));
 assert.equal(comparisonPage(rows,0).rows.length,COMPARISON_PAGE_SIZE);
 assert.deepEqual([comparisonPage(rows,999).start,comparisonPage(rows,999).rows.length],[30,1]);
 assert.deepEqual([comparisonPage([],0).pageCount,comparisonPage([],0).rows.length],[1,0]);
 for(const p of [Infinity,NaN,-2,1e20])
   assert.ok(comparisonPage(rows,p).rows.length<=COMPARISON_PAGE_SIZE);
});
test('malformed nested records fail closed rather than throw',()=>{
 for(const value of [
  {...fixture(),assistance:{left:null,right:{guided:1,independent:1}}},
  {...fixture(),nodes:[{...fixture().nodes[0],left:undefined}]},
  {...fixture(),left:{revision:1}},
  {...fixture(),nodes:null},
  null
 ])assert.doesNotThrow(()=>assert.equal(validComparison(value),false));
});

test('deep unexpected fields are blocked before React receives the DTO',()=>{
 const cases=[
  x=>{x.extraPrivateNote='DO_NOT_RENDER'},
  x=>{x.left.privateOwnerId='owner-secret'},
  x=>{x.assistance.left.userId='private-member'},
  x=>{x.summary.members=['private-person']},
  x=>{x.nodes[0].differences.privateReason='sensitive text'},
  x=>{x.nodes[0].consequences.left={
   immediate:{trust:2},observedDeferred:[],cumulativeFromInitial:{trust:12},
   descriptiveSignals:[],reason:'DO_NOT_RENDER'}},
  x=>{x.nodes[0].consequences.right={
   immediate:{trust:2},observedDeferred:[{observedSequence:2,node:'review',delta:{trust:1},rawNote:'private'}],
   cumulativeFromInitial:{trust:12},descriptiveSignals:['observed_deferred_effect']}},
  x=>{x.metrics[0].attemptOwner='person-id'},
 ];
 for(const modify of cases){
  const x=fixture();modify(x);
  assert.equal(validComparison(x),false);
 }
});
test('valid, strictly shaped observed consequences can cross the private projection',()=>{
 const x=fixture();
 x.nodes[0].consequences.left={
  immediate:{trust:2},observedDeferred:[{observedSequence:2,node:'review',delta:{trust:1}}],
  cumulativeFromInitial:{trust:13},descriptiveSignals:['observed_deferred_effect']
 };
 assert.equal(validComparison(x),true);
});
test('reject getter and hidden symbol data without evaluating accessors',()=>{
 const x=fixture();let calls=0;
 Object.defineProperty(x.nodes[0].left,'privateReason',{enumerable:true,get(){calls++;throw Error('secret evaluated')}});
 assert.equal(validComparison(x),false);
 assert.equal(calls,0);
 const y=fixture();y.nodes[0].right[Symbol('private')]='not serialized';
 assert.equal(validComparison(y),false);
});
test('fail closed on malformed deltas, consequences and illegal signal fields',()=>{
 for(const modify of [
  x=>{x.nodes[0].differences.confidenceDelta=Infinity},
  x=>{x.nodes[0].differences.sequenceDelta=1.5},
  x=>{x.nodes[0].consequences.left={immediate:{trust:NaN},observedDeferred:[],
    cumulativeFromInitial:{trust:1},descriptiveSignals:[]}},
  x=>{x.nodes[0].consequences.left={immediate:{trust:1},observedDeferred:[],
    cumulativeFromInitial:{trust:1},descriptiveSignals:['guess_the_winner']}},
 ]){const x=fixture();modify(x);assert.equal(validComparison(x),false)}
});
