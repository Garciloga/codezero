import test from 'node:test';import assert from 'node:assert/strict';import {evaluateContextScope} from '../scripts/lib/nara-context-diagnostics-v51.mjs';
const r=evaluateContextScope();
for(const [name,ok] of r.checks)test(name,()=>assert.ok(ok));
test('recorded regression metrics',()=>assert.deepEqual(r.metrics,{"positiveTotal":16,"positiveBefore":16,"positiveAfter":16,"negativeTotal":14,"negativeBefore":7,"negativeAfter":0,"billingTotal":3,"billingClarified":2,"billingAdmitted":1,"overlap":1,"previousFailuresHeld":3}));
