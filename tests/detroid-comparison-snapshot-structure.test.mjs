import test from 'node:test';
import assert from 'node:assert/strict';
import {comparisonSnapshot} from '../lib/detroid/comparison-snapshot.ts';

const attempt=()=>({id:'first',revision:3,ownerId:'owner',organizationId:null,commands:[{requestId:'r1',node:'n1',choice:'a',reason:'Análisis contextual de resultados.',confidence:80,assistance:'independent'}]});

test('nonenumerable metadata cannot silently disappear from a read snapshot',()=>{
 const row=attempt();Object.defineProperty(row,'policy',{value:'deny',enumerable:false});
 assert.throws(()=>comparisonSnapshot(row),/INVALID_COMPARISON_SNAPSHOT/);
});
test('nested symbol keys and array symbol properties cannot be silently omitted',()=>{
 const row=attempt();row.commands[0][Symbol('policy')]='deny';
 assert.throws(()=>comparisonSnapshot(row),/INVALID_COMPARISON_SNAPSHOT/);
 const list=[1,2];list[Symbol('internal')]='deny';
 assert.throws(()=>comparisonSnapshot({list}),/INVALID_COMPARISON_SNAPSHOT/);
});
test('object getters are rejected without being evaluated',()=>{
 let calls=0;const row=attempt();Object.defineProperty(row,'active',{enumerable:true,get(){calls++;throw Error('leaked execution');}});
 assert.throws(()=>comparisonSnapshot(row),/INVALID_COMPARISON_SNAPSHOT/);
 assert.equal(calls,0);
});
test('array accessor indices fail closed without being evaluated',()=>{
 let calls=0;const row=attempt();Object.defineProperty(row.commands,0,{enumerable:true,configurable:true,get(){calls++;throw Error('unexpected');}});
 assert.throws(()=>comparisonSnapshot(row),/INVALID_COMPARISON_SNAPSHOT/);
 assert.equal(calls,0);
});
test('frozen plain JSON objects and arrays remain accepted',()=>{
 const row=attempt();Object.freeze(row.commands[0]);Object.freeze(row.commands);Object.freeze(row);
 assert.equal(comparisonSnapshot(row),comparisonSnapshot(structuredClone(row)));
});
test('null prototype dictionaries serialize stably regardless of insertion order',()=>{
 const a=Object.assign(Object.create(null),{id:'x',owner:'owner',version:3});
 const b=Object.assign(Object.create(null),{version:3,owner:'owner',id:'x'});
 assert.equal(comparisonSnapshot(a),comparisonSnapshot(b));
});
test('adding a symbol to reused mutable objects prevents false snapshot equality',()=>{
 const row=attempt(),before=comparisonSnapshot(row);
 row[Symbol('verified')]=true;
 assert.ok(before);
 assert.throws(()=>comparisonSnapshot(row),/INVALID_COMPARISON_SNAPSHOT/);
});
test('custom non-index array props and non-enumerable array indices are denied',()=>{
 const extras=[1,2];extras.extra='yes';
 assert.throws(()=>comparisonSnapshot(extras),/INVALID_COMPARISON_SNAPSHOT/);
 const invisible=[1,2];Object.defineProperty(invisible,0,{value:1,enumerable:false});
 assert.throws(()=>comparisonSnapshot(invisible),/INVALID_COMPARISON_SNAPSHOT/);
});
