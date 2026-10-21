import test from 'node:test';
import assert from 'node:assert/strict';
import {formatMXNCents,formatBIValue} from '../lib/business-intelligence/format.mjs';
test('MXN cents formatting retains pennies exactly',()=>{
 assert.equal(formatMXNCents(0),'$0.00');
 assert.equal(formatMXNCents(1),'$0.01');
 assert.equal(formatMXNCents(105),'$1.05');
 assert.equal(formatMXNCents(123456),'$1,234.56');
 assert.equal(formatMXNCents(1000000000000001),'$10,000,000,000,000.01');
});
test('display respects null vs zero and never reports fabricated currency',()=>{
 assert.equal(formatBIValue(null,'revenue_cents'),'Sin datos');
 assert.equal(formatBIValue(0,'revenue_cents'),'$0.00');
 assert.equal(formatBIValue(250,'revenue_cents'),'$2.50');
 assert.equal(formatBIValue(null,'activity_events'),'Sin datos');
 assert.equal(formatBIValue(0,'activity_events'),'0');
});
test('unsafe integers and invalid data are rejected',()=>{
 for(const value of [-1,1.1,Number.NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){
   assert.throws(()=>formatMXNCents(value),/INVALID_MONEY_CENTS/);
 }
});
