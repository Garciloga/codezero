import test from 'node:test';
import assert from 'node:assert/strict';
import {riskDirection} from './risk-indicator.ts';
test('positive observed narrative change is increased',()=>assert.equal(riskDirection({before:-2,after:3,change:5}),'increased'));
test('negative change is decreased, not automatic professional success',()=>assert.equal(riskDirection({before:5,after:2,change:-3}),'decreased'));
test('zero change is unchanged, including zero states',()=>assert.equal(riskDirection({before:0,after:0,change:0}),'unchanged'));
test('missing snapshots remain unavailable rather than zero',()=>{
 assert.equal(riskDirection({before:null,after:0,change:null}),'unavailable');
 assert.equal(riskDirection(null),'unavailable');
});
test('overflow/invalid differences remain unavailable',()=>{
 assert.equal(riskDirection({before:-Number.MAX_VALUE,after:Number.MAX_VALUE,change:null}),'unavailable');
 assert.equal(riskDirection({before:1,after:2,change:Infinity}),'unavailable');
});
