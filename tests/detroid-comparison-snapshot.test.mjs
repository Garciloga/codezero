import test from 'node:test';
import assert from 'node:assert/strict';
import {comparisonSnapshot} from '../lib/detroid/comparison-snapshot.ts';

const command={requestId:'request',node:'request',choice:'promise',confidence:61,assistance:'guided',reason:'Análisis completo de capacidad y riesgos.'};
const attempt={id:'record',revision:2,ownerId:'actor',organizationId:null,scenarioId:'case',scenarioVersion:1,company:'Acme',commands:[command],metadata:{locked:false,scope:['a','b']}};

test('reordered JSON object keys and nested command properties are equivalent',()=>{
 const copy=structuredClone(attempt);
 const reordered=Object.fromEntries(Object.entries(copy).reverse());
 reordered.commands[0]=Object.fromEntries(Object.entries(command).reverse());
 reordered.metadata=Object.fromEntries(Object.entries(copy.metadata).reverse());
 assert.equal(comparisonSnapshot(attempt),comparisonSnapshot(reordered));
});
test('nested history changes under the same revision are detected',()=>{
 const baseline=comparisonSnapshot(attempt),copy=structuredClone(attempt);
 copy.commands[0].confidence=29;
 assert.notEqual(comparisonSnapshot(copy),baseline);
 assert.equal(comparisonSnapshot(attempt),baseline);
});
test('authorization-related metadata and ownership changes are included, not dropped',()=>{
 for(const patch of [{ownerId:'other'},{organizationId:'company-a'},{metadata:{locked:true,scope:['a','b']}},{active:false}]){
  const changed={...structuredClone(attempt),...patch};
  assert.notEqual(comparisonSnapshot(changed),comparisonSnapshot(attempt));
 }
});
test('command list order remains significant',()=>{
 const copy=structuredClone(attempt);
 copy.commands.push({...copy.commands[0],requestId:'two'});
 const reverse=structuredClone(copy);reverse.commands.reverse();
 assert.notEqual(comparisonSnapshot(copy),comparisonSnapshot(reverse));
});
test('absence, null and present values cannot collapse into one fingerprint',()=>{
 const without={a:1},withNull={a:1,b:null},withFalse={a:1,b:false};
 assert.notEqual(comparisonSnapshot(without),comparisonSnapshot(withNull));
 assert.notEqual(comparisonSnapshot(withNull),comparisonSnapshot(withFalse));
});
test('capture returns immutable string independent of later in-place repository mutation',()=>{
 const row=structuredClone(attempt),before=comparisonSnapshot(row);
 row.commands[0].reason='Alguien cambió la justificación tras la primera lectura';
 assert.notEqual(comparisonSnapshot(row),before);
});
test('reject invalid JSON primitives rather than silently omitting values',()=>{
 for(const value of [undefined,NaN,Infinity,-Infinity,BigInt(1),Symbol('s'),()=>1,{a:undefined},{a:NaN},{a:()=>1}])
  assert.throws(()=>comparisonSnapshot(value),/INVALID_COMPARISON_SNAPSHOT/);
});
test('reject cycles and objects with special prototype or toJSON functions',()=>{
 const cycle={id:1};cycle.self=cycle;
 assert.throws(()=>comparisonSnapshot(cycle),/INVALID_COMPARISON_SNAPSHOT/);
 assert.throws(()=>comparisonSnapshot(new Date()),/INVALID_COMPARISON_SNAPSHOT/);
 assert.throws(()=>comparisonSnapshot({x:1,toJSON(){return {x:2};}}),/INVALID_COMPARISON_SNAPSHOT/);
});
test('shared non-cyclic references work and preserve repeated values',()=>{
 const shared={x:1};
 assert.equal(comparisonSnapshot({a:shared,b:shared}),comparisonSnapshot({b:{x:1},a:{x:1}}));
});
test('unusual JSON keys cannot corrupt the serialization',()=>{
 const data=JSON.parse('{"__proto__":{"admin":true},"constructor":5,"prototype":8}');
 const original=Object.fromEntries(Object.entries(data).reverse());
 assert.equal(comparisonSnapshot(data),comparisonSnapshot(original));
 assert.equal({}.admin,undefined);
});
test('deep inputs and huge collections fail before unbounded traversal',()=>{
 let value={end:true};for(let i=0;i<80;i++)value={next:value};
 assert.throws(()=>comparisonSnapshot(value),/COMPARISON_SNAPSHOT_LIMIT/);
 assert.throws(()=>comparisonSnapshot(Array.from({length:100001},()=>0)),/COMPARISON_SNAPSHOT_LIMIT/);
});
test('undefined array elements and sparse arrays cannot alias valid JSON arrays',()=>{
 assert.throws(()=>comparisonSnapshot([undefined]),/INVALID_COMPARISON_SNAPSHOT/);
 assert.throws(()=>comparisonSnapshot(new Array(1)),/INVALID_COMPARISON_SNAPSHOT/);
});
