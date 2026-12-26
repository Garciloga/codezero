import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleInternalOperations, INTERNAL_OPERATIONS} from '../lib/internal-operations.mjs';

test('no permissions exposes no modules or navigation', () => {
  assert.deepEqual(visibleInternalOperations(new Set()), {available: [], planned: []});
  assert.deepEqual(visibleInternalOperations(null), {available: [], planned: []});
});

test('finance roles only see the finance route', () => {
  const modules = visibleInternalOperations(new Set(['finance.view', 'finance.write']));
  assert.deepEqual(modules.available.map(m=>m.href), ['/internal/finance']);
  assert.equal(modules.planned.length, 0);
});

test('staff read access cannot expose the owner-only administration route', () => {
  const modules = visibleInternalOperations(['staff.view','support.view']);
  assert.deepEqual(modules.available.map(m=>m.href),['/internal/support']);
  assert.deepEqual(modules.planned.map(m=>m.id),['team']);
  assert.ok(modules.planned.every(m=>m.href===null));
});

test('owner gets integrated routes; academic editor stays gated', () => {
  const modules = visibleInternalOperations(new Set(INTERNAL_OPERATIONS.map(m=>m.permission)),true);
  assert.deepEqual(modules.available.map(m=>m.href), ['/internal/finance','/internal/team','/internal/support','/internal/cs','/internal/sales','/internal/marketing','/internal/operations','/internal/audit']);
  assert.deepEqual(modules.planned.map(m=>m.id),['academic']);
  const enabled=visibleInternalOperations(new Set(['academic.view']),false,true);
  assert.deepEqual(enabled.available.map(m=>m.href),['/internal/academic/courses']);
  assert.deepEqual(visibleInternalOperations(new Set(),true,true),{available:[],planned:[]});
  assert.ok(modules.planned.every(m=>m.href===null));
});

test('unknown grants never create modules or links', () => {
  const result = visibleInternalOperations(['finance.write','customer.learning.view','malicious.permission'],true);
  assert.deepEqual(result,{available:[],planned:[]});
});

test('modules have unique ids, permissions and known-safe destinations', () => {
  assert.equal(new Set(INTERNAL_OPERATIONS.map(m=>m.id)).size, INTERNAL_OPERATIONS.length);
  assert.equal(new Set(INTERNAL_OPERATIONS.map(m=>m.permission)).size, INTERNAL_OPERATIONS.length);
  for(const module of INTERNAL_OPERATIONS.filter(m=>m.href))assert.match(module.href,/^\/internal\/[a-z-]+$/);
});
