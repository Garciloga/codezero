import test from 'node:test';import assert from 'node:assert/strict';import {evaluateReviewLanes} from '../scripts/lib/nara-review-diagnostics-v48.mjs';
const r=evaluateReviewLanes();
for(const [name,ok] of r.checks)test(name,()=>assert.ok(ok));
test('reproduce recorded metrics',()=>assert.deepEqual(r.metrics,{"positiveTotal":20,"negativeTotal":12,"exactOverlap":0,"existingPositiveAnswers":1,"eligible":19,"baselineTop3":16,"v47Top3":9,"reviewUnion":16,"baselineLost":0,"addedExpected":0,"negativeOriginalHints":5,"negativeAdditionalHints":0,"negativeBaselineAnswers":0}));
test('reproduce prior error analysis',()=>{assert.equal(r.priorAnalysis.lost,7);assert.equal(r.priorAnalysis.gained,1);assert.equal(r.priorAnalysis.lexicalFilterLosses,7);});
