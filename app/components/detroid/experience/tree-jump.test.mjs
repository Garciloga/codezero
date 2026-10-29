import test from 'node:test';
import assert from 'node:assert/strict';
import {recordedTreeJump} from './tree-jump.ts';
test('first, middle and last recorded decisions map to zero-based indices',()=>{
 assert.equal(recordedTreeJump('1',5001),0);
 assert.equal(recordedTreeJump('125',5001),124);
 assert.equal(recordedTreeJump('5001',5001),5000);
});
test('input may contain surrounding whitespace without changing the destination',()=>{
 assert.equal(recordedTreeJump('  7  ',10),6);
});
test('zero and out-of-range choices cannot navigate',()=>{
 for(const value of ['0','11','999','-1'])assert.equal(recordedTreeJump(value,10),null);
});
test('future or nonexistent nodes cannot be opened',()=>{
 assert.equal(recordedTreeJump('3',2),null);
 assert.equal(recordedTreeJump('2',2),1);
});
test('non-decimal input cannot coerce into a decision index',()=>{
 for(const value of ['1.5','1e3','+2','0x2','1,000','1_000','1/2'])assert.equal(recordedTreeJump(value,5001),null);
});
test('unicode numbers are not silently reinterpreted',()=>{
 for(const value of ['٢','５','١'])assert.equal(recordedTreeJump(value,10),null);
});
test('empty input, spaces, control characters and long payloads fail safely',()=>{
 for(const value of ['','  ','1\n2','123456789','1\t1'])assert.equal(recordedTreeJump(value,10000),null);
});
test('invalid total never exposes any selection',()=>{
 for(const total of [-1,0,NaN,Infinity,1.5])assert.equal(recordedTreeJump('1',total),null);
});
test('valid input with leading zeros resolves only if in visible history',()=>{
 assert.equal(recordedTreeJump('00002',2),1);
 assert.equal(recordedTreeJump('00003',2),null);
});
test('large integer overflows and fractional totals cannot be exploited',()=>{
 assert.equal(recordedTreeJump('99999999',5001),null);
 assert.equal(recordedTreeJump('1',Number.MAX_SAFE_INTEGER+1),null);
});
