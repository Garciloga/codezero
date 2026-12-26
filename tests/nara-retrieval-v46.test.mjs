import test from 'node:test';import assert from 'node:assert/strict';import {evaluateRetrieval} from '../scripts/lib/nara-retrieval-diagnostics-v46.mjs';
const r=evaluateRetrieval();
for(const [name,ok] of r.checks)test(name,()=>assert.ok(ok));
test('reproduce recorded metrics',()=>assert.deepEqual(r.metrics,{"positiveTotal":24,"negativeTotal":12,"exactOverlap":0,"existingExpectedAnswers":0,"eligible":24,"baselineTop3":22,"newTop3":21,"combinedTop3":23,"newTop1":20,"negativeWithNewHints":0,"negativeWithBaselineAnswers":0}));
