import test from 'node:test';
import assert from 'node:assert/strict';
import {validComparison, comparisonPage, COMPARISON_PAGE_SIZE} from './comparison-projection.ts';

const attempt = (id, revision) => ({id, revision});
const decision = (sequence, choice, assistance = 'independent') => ({sequence, choice, label:'Choice '+choice, reason:'Reason', confidence:65, assistance});
const fixture = () => ({
  kind:'saved_attempt_comparison', scenario:'chapter-01', version:1,
  left:attempt('left',2), right:attempt('right',4),
  basis:'same_scenario_version', sameCase:true, requiresReview:true, grantsIndependentEvidence:false,
  decisions:[
    {node:'intro',title:'Intro',left:decision(1,'a'),right:decision(1,'b','guided'),choiceChanged:true,assistanceChanged:true},
    {node:'fork',title:'Fork',left:decision(2,'c'),right:null,choiceChanged:null,assistanceChanged:null},
    {node:'other',title:'Other',left:null,right:decision(2,'d'),choiceChanged:null,assistanceChanged:null}
  ],
  metrics:[{metric:'trust',left:10,right:15,difference:5},{metric:'risk',left:20,right:12,difference:-8}],
  assistance:{left:{guided:0,independent:2},right:{guided:1,independent:2}}
});
test('allows two distinct authorized projection references from the same scenario/version', () => {
  assert.equal(validComparison(fixture()), true);
});
test('rejects same ID, bad revision, incomplete comparison policy and wrong basis', () => {
  for(const patch of [
    {right:attempt('left',4)}, {left:attempt('left',-1)}, {grantsIndependentEvidence:true},
    {requiresReview:false}, {sameCase:false}, {basis:'cross_version'}, {version:0}
  ]) assert.equal(validComparison({...fixture(),...patch}), false);
});
test('unvisited nodes remain null, not a changed decision', () => {
  const c=fixture();
  assert.equal(c.decisions[1].right,null);
  assert.equal(c.decisions[1].choiceChanged,null);
  assert.equal(validComparison(c),true);
  c.decisions[1].choiceChanged=true;
  assert.equal(validComparison(c),false);
});
test('compares decisions by node; own sequence numbers need not match', () => {
  const c=fixture(); c.decisions[0].right.sequence=3;
  assert.equal(validComparison(c),true);
});
test('rejects false change flags, corrupted side data and duplicate node IDs', () => {
  const badFlags=fixture();badFlags.decisions[0].choiceChanged=false;assert.equal(validComparison(badFlags),false);
  const badConfidence=fixture();badConfidence.decisions[0].left.confidence=101;assert.equal(validComparison(badConfidence),false);
  const duplicate=fixture();duplicate.decisions.push({...duplicate.decisions[0]});assert.equal(validComparison(duplicate),false);
});
test('simulated metric arithmetic and finite quantities are required', () => {
  for(const diff of [Infinity, 999, NaN]) {
    const c=fixture();c.metrics[0].difference=diff;assert.equal(validComparison(c),false);
  }
  const c=fixture();c.assistance.left.guided=-1;assert.equal(validComparison(c),false);
});
test('bounded decision pages preserve first, last and empty states', () => {
  const rows=Array.from({length:31},(_,index)=>({...fixture().decisions[0],node:'n'+index}));
  assert.equal(comparisonPage(rows,0).rows.length,COMPARISON_PAGE_SIZE);
  assert.deepEqual([comparisonPage(rows,999).start,comparisonPage(rows,999).rows.length],[30,1]);
  assert.deepEqual([comparisonPage([],0).pageCount,comparisonPage([],0).rows.length],[1,0]);
});
test('non-finite page numbers cannot trigger a giant render',()=>{
  const rows=Array.from({length:10000},(_,index)=>({...fixture().decisions[0],node:'n'+index}));
  for(const page of [Infinity,NaN,-2,1e20]) assert.ok(comparisonPage(rows,page).rows.length<=COMPARISON_PAGE_SIZE);
});
test('malformed nested records fail closed instead of throwing',()=>{
  for (const malformed of [
    {...fixture(),assistance:{left:null,right:{guided:1,independent:1}}},
    {...fixture(),decisions:[{...fixture().decisions[0],left:undefined}]},
    {...fixture(),left:{revision:1}},
  ]) assert.doesNotThrow(()=>{assert.equal(validComparison(malformed),false)});
});
