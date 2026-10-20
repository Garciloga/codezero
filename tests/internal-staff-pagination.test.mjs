import test from 'node:test';
import assert from 'node:assert/strict';
import {parseStaffPage, staffPageWindow, STAFF_PAGE_SIZE} from '../lib/internal-staff-pagination.mjs';

test('page parsing rejects hostile and malformed values', () => {
  for (const input of [undefined, null, '', '0', '-2', '1.2', '01', '+1', 'Infinity', '1000000', '1e4', [], {toString(){throw new Error('unexpected')}}]) {
    assert.equal(parseStaffPage(input),1,`input: ${typeof input==='object'?'object':String(input)}`);
  }
});

test('valid pages remain bounded positive integers', () => {
  assert.equal(parseStaffPage('1'),1);
  assert.equal(parseStaffPage('2'),2);
  assert.equal(parseStaffPage('999999'),999999);
});

test('empty and first page render correct ranges', () => {
  assert.deepEqual(staffPageWindow(1,0),{page:1,pages:1,offset:0,first:0,last:0,hasPrevious:false,hasNext:false});
  assert.deepEqual(staffPageWindow(1,29),{page:1,pages:2,offset:0,first:1,last:STAFF_PAGE_SIZE,hasPrevious:false,hasNext:true});
});

test('second and terminal pages do not repeat users', () => {
  assert.deepEqual(staffPageWindow(2,29),{page:2,pages:2,offset:25,first:26,last:29,hasPrevious:true,hasNext:false});
  assert.deepEqual(staffPageWindow(100,29),staffPageWindow(2,29));
  assert.equal(staffPageWindow(999999,2500).last,2500);
});

test('invalid totals fail closed rather than presenting partial results', () => {
  for(const count of [undefined,null, -1, NaN, Infinity, 1.5, '26'])assert.throws(()=>staffPageWindow(1,count),/INVALID_STAFF_COUNT/);
});
