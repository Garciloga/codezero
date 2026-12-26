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
  assert.deepEqual(staffPageWindow(1,0),{page:1,pages:1,offset:0,first:0,last:0,expected:0,hasPrevious:false,hasNext:false});
  assert.deepEqual(staffPageWindow(1,29),{page:1,pages:2,offset:0,first:1,last:STAFF_PAGE_SIZE,expected:STAFF_PAGE_SIZE,hasPrevious:false,hasNext:true});
});

test('second and terminal pages do not repeat users', () => {
  assert.deepEqual(staffPageWindow(2,29),{page:2,pages:2,offset:25,first:26,last:29,expected:4,hasPrevious:true,hasNext:false});
  assert.deepEqual(staffPageWindow(100,29),staffPageWindow(2,29));
  assert.equal(staffPageWindow(999999,2500).last,2500);
});

test('invalid totals fail closed rather than presenting partial results', () => {
  for(const count of [undefined,null, -1, NaN, Infinity, 1.5, '26'])assert.throws(()=>staffPageWindow(1,count),/INVALID_STAFF_COUNT/);
});

test('an empty team is a valid state: the owner can still invite the first person', async () => {
  const {readFile}=await import('node:fs/promises');
  const page=await readFile(new URL('../app/internal/team/page.tsx',import.meta.url),'utf8');
  assert.match(page,/staff\.length!==pager\.expected/);
  assert.equal(staffPageWindow(1,0).expected,0);
  assert.equal(staffPageWindow(1,1).expected,1);
});

test('the staff function accepts every permission the screen offers', async () => {
  const {readFile}=await import('node:fs/promises');
  const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
  const sql=await read('supabase/migrations/20261226110000_internal_staff_academic_permissions.sql');
  const list=(await read('lib/internal-access.ts')).match(/export const PERMISSIONS = \[([^\]]*)\]/)[1];
  const allowed=sql.match(/p_permission NOT IN\s*\(([^)]*)\)/)[1];
  const keys=text=>[...text.matchAll(/'([^']+)'/g)].map(m=>m[1]).sort();
  assert.deepEqual(keys(allowed),keys(list));
  assert.doesNotMatch(sql,/GRANT EXECUTE[^;]*TO (anon|authenticated|PUBLIC)/i);
});
