import test from 'node:test';import assert from 'node:assert/strict';import {evaluateIntent} from '../scripts/lib/nara-intent-diagnostics-v49.mjs';
const r=evaluateIntent();
for(const [name,ok] of r.checks)test(name,()=>assert.ok(ok));
test('reproduce recorded metrics',()=>assert.deepEqual(r.metrics,{"positiveTotal":24,"negativeTotal":18,"exactOverlap":0,"positiveAdmitted":24,"positiveClarify":0,"positiveHeld":0,"negativeAdmitted":0,"negativeClarify":4,"negativeHeld":14,"negativeHintsBefore":8,"negativeHintsAfter":0,"positiveHintsBefore":23,"positiveHintsAfter":23}));
