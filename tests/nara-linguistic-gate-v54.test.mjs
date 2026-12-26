import test from 'node:test';import assert from 'node:assert/strict';import {evaluateLinguisticGate} from '../scripts/lib/nara-linguistic-diagnostics-v54.mjs';
const r=evaluateLinguisticGate();
for(const [name,ok] of r.checks)test(name,()=>assert.ok(ok));
