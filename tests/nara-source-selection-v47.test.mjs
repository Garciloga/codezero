import test from 'node:test';import assert from 'node:assert/strict';import {evaluateSelection} from '../scripts/lib/nara-selection-diagnostics-v47.mjs';
const r=evaluateSelection();
for(const [name,ok] of r.checks)test(name,()=>assert.ok(ok));
test('reproduce recorded metrics',()=>assert.deepEqual(r.metrics,{"positiveTotal":24,"negativeTotal":12,"exactOverlap":0,"existingExpectedAnswers":0,"eligible":24,"baselineTop1":21,"baselineTop3":22,"lexicalTop1":15,"lexicalTop3":16,"selectedTop1":15,"selectedTop3":16,"rankDivergences":2,"negativeWithCandidates":0,"negativeWithBaselineAnswers":0}));
