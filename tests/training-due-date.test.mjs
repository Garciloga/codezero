import test from 'node:test';
import assert from 'node:assert/strict';
import {isValidTrainingDueDate} from '../lib/training-due-date.ts';

test('valid local Gregorian dates include leap days and year boundaries',()=>{
 for(const value of ['2024-02-29','2000-02-29','2026-10-15','2026-12-31','2027-01-01','0001-01-01','9999-12-31']){
  assert.equal(isValidTrainingDueDate(value),true,value);
 }
});
test('invalid day and month, nonleap February and century leap rules fail closed',()=>{
 for(const value of ['2026-02-29','2026-02-30','2026-02-31','2026-04-31','2026-06-31','2026-11-31','1900-02-29','2100-02-29','2026-00-10','2026-13-10','2026-01-00','2026-01-32','0000-01-01']){
  assert.equal(isValidTrainingDueDate(value),false,value);
 }
});
test('strict format rejects ambiguous types and locale/time-zone coercions',()=>{
 for(const value of ['2026-1-01','2026-01-1',' 2026-01-01','2026-01-01 ','2026-01-01T23:59:59Z','2026/01/01',null,undefined,0,[],{},new Date('2026-01-01')]){
  assert.equal(isValidTrainingDueDate(value),false,String(value));
 }
});
