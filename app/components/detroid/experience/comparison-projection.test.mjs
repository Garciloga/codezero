import test from 'node:test';
import assert from 'node:assert/strict';
import {validComparison,comparisonPage,COMPARISON_PAGE_SIZE} from './comparison-projection.ts';
import {comparisonFixture} from './comparison-fixture.mjs';

test('accepts only the redacted presentation contract',()=>{
  assert.equal(validComparison(comparisonFixture()),true);
});
test('rejects legacy unredacted comparison with private reasons',()=>{
  const x=comparisonFixture();
  x.kind='saved_attempt_comparison';
  assert.equal(validComparison(x),false);
});
test('rejects private text extra keys at top, decision, node and consequence',()=>{
  const a=comparisonFixture();a.nodes[0].left.reason='private';assert.equal(validComparison(a),false);
  const b=comparisonFixture();b.nodes[0].reason='private';assert.equal(validComparison(b),false);
  const c=comparisonFixture();c.reason='private';assert.equal(validComparison(c),false);
  const d=comparisonFixture();d.nodes[0].consequences.left.reason='private';assert.equal(validComparison(d),false);
});
test('requires explicit reasonTextIncluded false and simulation-policy flags',()=>{
  const x=comparisonFixture();x.reasonTextIncluded=true;assert.equal(validComparison(x),false);
  const y=comparisonFixture();y.outcomesAreSimulated=false;assert.equal(validComparison(y),false);
  const z=comparisonFixture();z.grantsIndependentEvidence=true;assert.equal(validComparison(z),false);
});
test('validates both IDs and revisions of saved attempts',()=>{
  const x=comparisonFixture();x.right.id=x.left.id;assert.equal(validComparison(x),false);
  const y=comparisonFixture();y.right.revision=-1;assert.equal(validComparison(y),false);
});
test('allows one-sided visited branches but no false changed-value claims',()=>{
  const x=comparisonFixture();
  const row=x.nodes[0];row.presence='left_only';row.right=null;
  row.consequences.right=null;
  row.differences={choiceChanged:null,reasonChanged:null,confidenceDelta:null,sequenceDelta:null,assistanceChanged:null};
  x.summary={sharedNodes:0,leftOnlyNodes:1,rightOnlyNodes:0,changedChoices:0,changedReasons:0,changedAssistance:0};
  assert.equal(validComparison(x),true);
  x.nodes[0].differences.reasonChanged=true;assert.equal(validComparison(x),false);
});
test('checks descriptive change counters, not made-up mastery levels',()=>{
  const x=comparisonFixture();x.summary.changedChoices=0;assert.equal(validComparison(x),false);
  const y=comparisonFixture();y.summary.mastery=4;assert.equal(validComparison(y),false);
});
test('checks choice, assistance, confidence and sequence deltas',()=>{
  for(const key of ['choiceChanged','assistanceChanged','confidenceDelta','sequenceDelta']){
    const x=comparisonFixture();x.nodes[0].differences[key]=key==='confidenceDelta'?10:
      key==='sequenceDelta'?4:key==='assistanceChanged'?true:false;
    assert.equal(validComparison(x),false,key);
  }
});
test('accepts observed deferred deltas, but rejects malformed or sensitive ones',()=>{
  const x=comparisonFixture();x.nodes[0].consequences.left.observedDeferred=[
    {observedSequence:4,node:'step_four',delta:{engagement:-1}},
  ];
  assert.equal(validComparison(x),true);
  x.nodes[0].consequences.left.observedDeferred[0].userId='private';
  assert.equal(validComparison(x),false);
});
test('rejects nonfinite metrics and wrong difference arithmetic',()=>{
  const x=comparisonFixture();x.metrics[0].difference=999;assert.equal(validComparison(x),false);
  const y=comparisonFixture();y.metrics[0].left=NaN;assert.equal(validComparison(y),false);
});
test('limits visible pages even for a large synthetic history',()=>{
  const rows=Array.from({length:10000},(_,i)=>({...comparisonFixture().nodes[0],node:'step_'+i}));
  assert.equal(comparisonPage(rows,0).rows.length,COMPARISON_PAGE_SIZE);
  assert.equal(comparisonPage(rows,9999).rows.length,4);
  assert.equal(comparisonPage(rows,Infinity).page,0);
});
test('invalid nested values fail without throwing',()=>{
  for(const bad of [null,{}, {...comparisonFixture(),summary:null},
    {...comparisonFixture(),nodes:[null]},{...comparisonFixture(),assistance:{left:null,right:null}}]){
    assert.doesNotThrow(()=>assert.equal(validComparison(bad),false));
  }
});


test('one-sided comparisons require all five null difference keys',()=>{
  const base=comparisonFixture();
  const item=base.nodes[0];
  item.presence='left_only';item.right=null;item.consequences.right=null;
  base.summary={sharedNodes:0,leftOnlyNodes:1,rightOnlyNodes:0,changedChoices:0,changedReasons:0,changedAssistance:0};
  item.differences={choiceChanged:null,reasonChanged:null,confidenceDelta:null,sequenceDelta:null,assistanceChanged:null};
  assert.equal(validComparison(base),true);
  for (const key of Object.keys(item.differences)) {
    const invalid=comparisonFixture();
    invalid.nodes[0].presence='left_only';invalid.nodes[0].right=null;
    invalid.nodes[0].consequences.right=null;
    invalid.summary={...base.summary};
    invalid.nodes[0].differences={...item.differences};
    delete invalid.nodes[0].differences[key];
    assert.equal(validComparison(invalid),false,'missing '+key);
  }
  const empty=comparisonFixture();empty.nodes[0].presence='left_only';
  empty.nodes[0].right=null;empty.nodes[0].consequences.right=null;
  empty.summary={...base.summary};empty.nodes[0].differences={};
  assert.equal(validComparison(empty),false);
});

test('unknown difference fields cannot hide additional serialized data',()=>{
  const x=comparisonFixture();x.nodes[0].differences.userId='secret';
  assert.equal(validComparison(x),false);
});

test('rejects prototype-pollution identifiers in every nested compared metric map',()=>{
 const keys=['__proto__','constructor','prototype'];
 const locations=[
   x=>x.nodes[0].consequences.left.immediate,
   x=>x.nodes[0].consequences.right.cumulativeFromInitial,
 ];
 for(const key of keys){
  for(const locate of locations){
   const x=comparisonFixture();
   Object.defineProperty(locate(x),key,{enumerable:true,configurable:true,value:1});
   assert.equal(validComparison(x),false,key);
  }
  const y=comparisonFixture();
  y.nodes[0].consequences.left.observedDeferred=[
   {observedSequence:2,node:'step_two',delta:Object.fromEntries([[key,1]])}
  ];
  assert.equal(validComparison(y),false,'deferred '+key);
 }
});
test('rejects reserved and invalid top-level metric identifiers',()=>{
 for(const key of ['__proto__','constructor','prototype','bad.key',' ']){
  const x=comparisonFixture();x.metrics[0].metric=key;
  assert.equal(validComparison(x),false,key);
 }
});
test('the normal redacted comparison still passes after shared metric validation',()=>{
 const x=comparisonFixture();
 assert.equal(validComparison(x),true);
 assert.equal(JSON.stringify(x).includes('reasonText'),true); // policy marker only
 assert.equal(Object.hasOwn(x.nodes[0].left,'reason'),false);
});
