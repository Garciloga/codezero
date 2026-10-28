import test from 'node:test';
import assert from 'node:assert/strict';
import {publicComparisonView} from './public-comparison.ts';
import {validComparison} from './comparison-projection.ts';
import {comparisonFixture} from './comparison-fixture.mjs';
const fixture=()=>({kind:'ready',source:'authorized_personal_comparison',comparison:comparisonFixture()});

test('keeps only validated descriptive facts and policy flags',()=>{
 const out=publicComparisonView(fixture());
 assert.equal(out.kind,'ready');
 assert.equal(validComparison(out.comparison),true);
 assert.equal(out.comparison.reasonTextIncluded,false);
 assert.equal(out.comparison.grantsIndependentEvidence,false);
 assert.equal(out.comparison.summary.changedChoices,1);
});
test('detaches the comparison and all nested mutable objects from the server',()=>{
 const input=fixture(),out=publicComparisonView(input);
 assert.equal(out.kind,'ready');
 assert.notStrictEqual(out.comparison,input.comparison);
 assert.notStrictEqual(out.comparison.nodes[0],input.comparison.nodes[0]);
 assert.notStrictEqual(out.comparison.nodes[0].consequences.left.immediate,
                       input.comparison.nodes[0].consequences.left.immediate);
 assert.notStrictEqual(out.comparison.assistance.left,input.comparison.assistance.left);
 input.comparison.nodes[0].consequences.left.immediate.engagement=99;
 assert.equal(out.comparison.nodes[0].consequences.left.immediate.engagement,2);
});
test('never forwards nonenumerable private reason text from the comparison root',()=>{
 const input=fixture();
 Object.defineProperty(input.comparison,'privateReason',{value:'TOP_SECRET',enumerable:false});
 const out=publicComparisonView(input);
 assert.equal(out.kind,'ready');
 assert.equal('privateReason' in out.comparison,false);
 assert.equal(JSON.stringify(out).includes('TOP_SECRET'),false);
});
test('removes nonenumerable and symbol private properties at nested nodes',()=>{
 const input=fixture(),privateSymbol=Symbol('server-user');
 Object.defineProperty(input.comparison.nodes[0].left,'reason',{value:'private reason',enumerable:false});
 input.comparison.nodes[0].left[privateSymbol]='SECRET';
 const out=publicComparisonView(input);
 assert.equal(out.kind,'ready');
 assert.equal(Object.hasOwn(out.comparison.nodes[0].left,'reason'),false);
 assert.equal(Object.getOwnPropertySymbols(out.comparison.nodes[0].left).length,0);
});
test('rejects enumerable private text attached to presented decision',()=>{
 const input=fixture();
 input.comparison.nodes[0].left.reason='secret';
 assert.deepEqual(publicComparisonView(input),{kind:'denied'});
});
test('rejects reserved metrics and prototype injection',()=>{
 const input=fixture();
 Object.defineProperty(input.comparison.nodes[0].consequences.left.immediate,'__proto__',
  {value:2,enumerable:true});
 assert.deepEqual(publicComparisonView(input),{kind:'denied'});
});
test('rejects nonauthoritative source while preserving no data',()=>{
 const input=fixture();input.source='client_supplied';
 assert.deepEqual(publicComparisonView(input),{kind:'denied'});
});
test('denied, loading, unavailable, empty and error clear all former data',()=>{
 for(const kind of ['denied','loading','unavailable','empty','error'])
  assert.deepEqual(publicComparisonView({kind,comparison:comparisonFixture()}),{kind});
});
test('both one-sided and shared observed paths remain representable',()=>{
 const input=fixture(),c=input.comparison;
 const n=c.nodes[0];n.presence='left_only';n.right=null;n.consequences.right=null;
 n.differences={choiceChanged:null,reasonChanged:null,confidenceDelta:null,
  sequenceDelta:null,assistanceChanged:null};
 c.summary={sharedNodes:0,leftOnlyNodes:1,rightOnlyNodes:0,
  changedChoices:0,changedReasons:0,changedAssistance:0};
 const out=publicComparisonView(input);
 assert.equal(out.kind,'ready');
 assert.equal(out.comparison.nodes[0].right,null);
});
test('observed deferred effects are cloned and not future simulated consequences',()=>{
 const input=fixture();
 input.comparison.nodes[0].consequences.left.observedDeferred=[
  {observedSequence:3,node:'review',delta:{engagement:1}},
 ];
 const out=publicComparisonView(input);
 assert.equal(out.kind,'ready');
 assert.deepEqual(out.comparison.nodes[0].consequences.left.observedDeferred[0],
   {observedSequence:3,node:'review',delta:{engagement:1}});
 input.comparison.nodes[0].consequences.left.observedDeferred[0].delta.engagement=123;
 assert.equal(out.comparison.nodes[0].consequences.left.observedDeferred[0].delta.engagement,1);
});
test('hostile data getter fails closed instead of throwing or forwarding the source',()=>{
 const input=fixture();
 Object.defineProperty(input.comparison.nodes[0].left,'choice',{
  enumerable:true,get(){throw Error('unsafe getter');},
 });
 assert.doesNotThrow(()=>assert.deepEqual(publicComparisonView(input),{kind:'denied'}));
});
test('never mutates original authorized presentation',()=>{
 const input=fixture(),before=JSON.stringify(input);
 publicComparisonView(input);
 assert.equal(JSON.stringify(input),before);
});
test('malformed or missing input fails closed',()=>{
 for(const input of [undefined,null,{}, {kind:'ready',source:'authorized_personal_comparison'}])
  assert.deepEqual(publicComparisonView(input),{kind:'denied'});
});
