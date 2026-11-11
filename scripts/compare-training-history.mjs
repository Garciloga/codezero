import assert from 'node:assert/strict';
import {trainingFixture} from '../tests/helpers/training-page-fixture.mjs';
import {reviewProgressFixture} from '../tests/helpers/review-progress-fixture.mjs';
if (!process.env.GARCILOGA_TRAINING_BASELINE_ROOT || !process.env.GARCILOGA_REVIEW_BASELINE_ROOT) throw Error('Both baseline roots are required');
const before = trainingFixture({baseline: true, submissionRows: 1200, projectSubmissions: true});
const after = trainingFixture({submissionRows: 1200, projectSubmissions: true});
assert.equal(await after.render(), await before.render());
assert.deepEqual(after.props, before.props); assert.equal(after.calls.length, before.calls.length);
const bytes = x => Buffer.byteLength(JSON.stringify(x.transferredSubmissions));
assert.equal(before.transferredSubmissions.length, 1000); assert.equal(after.transferredSubmissions.length, 1000);
assert.ok(bytes(after) < bytes(before));
console.log(JSON.stringify({scope: 'synthetic projection JSON from database to server, not browser response or SQL latency', beforeBytes: bytes(before), afterBytes: bytes(after), rows: 1000, sameHtmlAndProps: true}));
const oldProgress = reviewProgressFixture({baseline: true}), newProgress = reviewProgressFixture();
assert.equal(newProgress.render(), oldProgress.render());
assert.equal(oldProgress.inspections(), 3600000); assert.equal(newProgress.inspections(), 6000);
console.log(JSON.stringify({scope: 'instrumented vote submission-ID inspections in real SSR component, not elapsed time', runs: 200, stages: 3, votes: 6000,
  beforeInspections: oldProgress.inspections(), afterInspections: newProgress.inspections(), sameHtml: true}));
