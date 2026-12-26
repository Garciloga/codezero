import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeObservedMetricChanges} from './metric-change-summary.ts';
const row=(before,after,change)=>({before,after,change});
test('counts observed directions without judging whether metrics are beneficial',()=>{
 assert.deepEqual(summarizeObservedMetricChanges([row(5,7,2),row(-1,-4,-3),row(2,2,0)]),{
  total:3,increased:1,decreased:1,unchanged:1,unavailable:0});
});
test('missing before or after are unknown, never zero or unchanged',()=>{
 const x=summarizeObservedMetricChanges([row(null,0,null),row(3,null,null),row(null,null,null)]);
 assert.deepEqual(x,{total:3,increased:0,decreased:0,unchanged:0,unavailable:3});
});
test('invalid and overflowed differences stay unavailable',()=>{
 const x=summarizeObservedMetricChanges([row(-Number.MAX_VALUE,Number.MAX_VALUE,null),row(1,2,Infinity),row(NaN,1,1)]);
 assert.deepEqual(x,{total:3,increased:0,decreased:0,unchanged:0,unavailable:3});
});
test('negative-value balances retain signed direction without severity thresholds',()=>{
 const x=summarizeObservedMetricChanges([row(-10,-1,9),row(-3,-6,-3)]);
 assert.deepEqual([x.increased,x.decreased],[1,1]);
});
test('empty authorized current decision has no invented metrics',()=>{
 assert.deepEqual(summarizeObservedMetricChanges([]),{total:0,increased:0,decreased:0,unchanged:0,unavailable:0});
});
test('defensive presentation limit is 128 existing rows',()=>{
 const list=Array.from({length:300},()=>row(0,1,1));
 const x=summarizeObservedMetricChanges(list);assert.equal(x.total,128);assert.equal(x.increased,128);
});
test('source rows are not mutated or enriched with fake scores',()=>{
 const source=Object.freeze([Object.freeze(row(0,1,1)),Object.freeze(row(2,1,-1))]);
 const x=summarizeObservedMetricChanges(source);
 assert.equal(x.increased,1);assert.equal(x.decreased,1);assert.deepEqual(Object.keys(x).sort(),['total','increased','decreased','unchanged','unavailable'].sort());
});
test('a change value without both snapshots is not considered observed',()=>{
 const x=summarizeObservedMetricChanges([row(null,3,3),row(3,null,-3)]);
 assert.equal(x.unavailable,2);assert.equal(x.increased+x.decreased,0);
});
test('zero change is unchanged, including negative and zero balances',()=>{
 const x=summarizeObservedMetricChanges([row(0,0,0),row(-3,-3,0)]);
 assert.equal(x.unchanged,2);
});
