import test from 'node:test';
import assert from 'node:assert/strict';
import {publicViewKind} from './public-view-kind.ts';
const personal=['loading','empty','error','denied','unavailable'];
const enterprise=[...personal,'insufficient'];
test('known ready status is preserved only as a status',()=>{
 assert.equal(publicViewKind({kind:'ready'},personal),'ready');
});
test('known personal statuses are preserved without payload serialization',()=>{
 for(const kind of personal)assert.equal(publicViewKind({kind,privateData:'SECRET'},personal),kind);
});
test('enterprise insufficient status is permitted only where declared',()=>{
 assert.equal(publicViewKind({kind:'insufficient'},enterprise),'insufficient');
 assert.equal(publicViewKind({kind:'insufficient'},personal),'denied');
});
test('missing and unsupported states are denied',()=>{
 for(const value of [undefined,null,{},[],{kind:undefined},{kind:'unknown'},
   {kind:'ready-but-not'}, {kind:1},{kind:true}])
  assert.equal(publicViewKind(value,personal),'denied');
});
test('hostile kind getter is caught and results in denied',()=>{
 const hostile={get kind(){throw Error('unexpected');}};
 assert.doesNotThrow(()=>assert.equal(publicViewKind(hostile,personal),'denied'));
});
test('prototype state cannot be used as an implicit arbitrary string',()=>{
 const value=Object.create({kind:'loading'});
 assert.equal(publicViewKind(value,personal),'loading');
});
test('no reference to an authorized or unauthorized view survives the result',()=>{
 const input={kind:'error',snapshot:{private:'SECRET'}};
 assert.equal(publicViewKind(input,personal),'error');
 assert.equal(typeof publicViewKind(input,personal),'string');
});
test('status validator does not mutate source or allowed list',()=>{
 const input={kind:'loading'}, before=JSON.stringify(input),statuses=[...personal];
 publicViewKind(input,statuses);
 assert.equal(JSON.stringify(input),before);assert.deepEqual(statuses,personal);
});
