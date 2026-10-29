import test from 'node:test';
import assert from 'node:assert/strict';
import {comparisonRows,comparisonMetricBars} from './comparison-view-model.ts';
import {comparisonFixture} from './comparison-fixture.mjs';
test('known-node filters preserve source order and never create route records',()=>{
 const a=comparisonFixture().nodes[0],b={...a,node:'b',differences:{...a.differences,choiceChanged:false}},c={...a,node:'c',presence:'left_only',right:null,differences:{...a.differences,choiceChanged:null}};
 const nodes=[a,b,c];assert.equal(comparisonRows(nodes,'all'),nodes);
 assert.deepEqual(comparisonRows(nodes,'changed').map(r=>r.node),['step_one']);
 assert.deepEqual(comparisonRows(nodes,'route_only').map(r=>r.node),['c']);assert.equal(nodes.length,3);
});
test('paired bars share one zero-centered scale and handle negative, zero and very large metrics',()=>{
 assert.deepEqual(comparisonMetricBars(-10,5),{left:{left:2,width:48},right:{left:50,width:24}});
 assert.deepEqual(comparisonMetricBars(0,0),{left:{left:50,width:0},right:{left:50,width:0}});
 const huge=comparisonMetricBars(Number.MAX_VALUE,-Number.MAX_VALUE);assert.equal(huge.left.width,48);assert.equal(huge.right.left,2);
 for(const value of [NaN,Infinity,-Infinity])assert.equal(comparisonMetricBars(value,2),null);
});
