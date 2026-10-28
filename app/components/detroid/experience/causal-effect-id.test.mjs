import test from 'node:test';
import assert from 'node:assert/strict';
import {validCausalEffectId} from './causal-effect-id.ts';

test('engine key zero index for first decision is valid',()=>assert.equal(validCausalEffectId('1-0',1,new Set()),true));
test('engine key for a delayed effect from an earlier decision is valid',()=>assert.equal(validCausalEffectId('1-3',1,new Set()),true));
test('large safe integer suffix is supported',()=>assert.equal(validCausalEffectId('1-5000',1,new Set()),true));
test('keys cannot claim an incorrect causal source',()=>assert.equal(validCausalEffectId('1-0',2,new Set()),false));
test('duplicate observed effect key is rejected',()=>assert.equal(validCausalEffectId('1-0',1,new Set(['1-0'])),false));
test('arbitrary private data cannot be mistaken for an engine key',()=>{
 for(const v of ['SECRET_REQUEST','private@example.test','1-secret','1-0:email'])
  assert.equal(validCausalEffectId(v,1,new Set()),false,String(v));
});
test('leading zeros and negative index are not canonical engine syntax',()=>{
 for(const v of ['01-0','1-00','1--1','1-+2','0-0'])
  assert.equal(validCausalEffectId(v,1,new Set()),false,v);
});
test('nonfinite and noninteger origin sequences are rejected',()=>{
 for(const v of [NaN,Infinity,0,-1,1.5,Number.MAX_SAFE_INTEGER+1])
  assert.equal(validCausalEffectId('1-0',v,new Set()),false,String(v));
});
test('index arithmetic must remain safe for JavaScript',()=>{
 assert.equal(validCausalEffectId('1-9007199254740992',1,new Set()),false);
});
test('identifier string is length bounded',()=>assert.equal(validCausalEffectId('1-'+'2'.repeat(101),1,new Set()),false));
test('null and nonstring values are rejected',()=>{
 for(const v of [null,undefined,1,{},['1-0']])
  assert.equal(validCausalEffectId(v,1,new Set()),false);
});
test('validator never changes the provided seen set',()=>{
 const seen=new Set(['2-0']);const before=[...seen];
 assert.equal(validCausalEffectId('1-0',1,seen),true);
 assert.deepEqual([...seen],before);
});
