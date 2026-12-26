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
test('inherited state cannot impersonate an explicitly granted rendering status',()=>{
 for(const kind of ['loading','ready','denied']){
  const value=Object.create({kind});
  assert.equal(publicViewKind(value,personal),'denied');
 }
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

test('null-prototype or class-instance statuses cannot bypass own-state checks',()=>{
 const detached=Object.create(null);detached.kind='ready';
 assert.equal(publicViewKind(detached,personal),'denied');
 class RenderState{kind='ready'}
 assert.equal(publicViewKind(new RenderState(),personal),'denied');
});
test('ordinary own-state objects, even frozen, remain valid for authorized readbacks',()=>{
 const ordinary=Object.freeze({kind:'ready'});
 assert.equal(publicViewKind(ordinary,personal),'ready');
 assert.equal(publicViewKind(Object.freeze({kind:'empty'}),personal),'empty');
});
test('proxy traps that throw while reading prototypes fail closed',()=>{
 const hostile=new Proxy({kind:'ready'},{getPrototypeOf(){throw Error('unsafe prototype')}});
 assert.doesNotThrow(()=>assert.equal(publicViewKind(hostile,personal),'denied'));
});
