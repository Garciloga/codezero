import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createActionAttempt} from '../lib/action-attempt.ts';
test('single synchronous claim and release even before React renders',()=>{
 const gate=createActionAttempt();assert.equal(gate.begin(),true);assert.equal(gate.begin(),false);assert.equal(gate.begin(),false);gate.end();assert.equal(gate.begin(),true);
});
test('uncertain retry uses the same key; payload changes and confirmation start a fresh operation',()=>{
 const gate=createActionAttempt(),key=gate.key({org:'a',request:'one'});
 gate.end();assert.equal(gate.key({org:'a',request:'one'}),key);
 const second=gate.key({org:'b',request:'one'});assert.notEqual(second,key);
 gate.confirmed();assert.notEqual(gate.key({org:'b',request:'one'}),second);
 assert.notEqual(createActionAttempt().key({org:'a',request:'one'}),key);
});
