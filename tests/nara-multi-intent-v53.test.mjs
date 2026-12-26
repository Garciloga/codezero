import test from 'node:test';import assert from 'node:assert/strict';import {evaluateMultiIntent} from '../scripts/lib/nara-multi-intent-diagnostics-v53.mjs';
const r=evaluateMultiIntent();
for(const [name,ok] of r.checks)test(name,()=>assert.ok(ok));
