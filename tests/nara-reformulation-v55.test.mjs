import test from 'node:test';import assert from 'node:assert/strict';import {evaluateReformulation} from '../scripts/lib/nara-reformulation-diagnostics-v55.mjs';
const r=evaluateReformulation();
for(const [name,ok] of r.checks)test(name,()=>assert.ok(ok));
