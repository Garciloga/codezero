import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const traces = JSON.parse(readFileSync(
  new URL('../docs/nara/NARA_TIME_OFF_STATIC_SOURCE_TRACES.json', import.meta.url), 'utf8'));
const queue = JSON.parse(readFileSync(
  new URL('../docs/nara/NARA_CANDIDATE_EVIDENCE_QUEUE.json', import.meta.url), 'utf8'));
const bank = JSON.parse(readFileSync(
  new URL('../docs/nara/customer-questions-1000.json', import.meta.url), 'utf8'));

test('three Time Off traces remain unresolved candidates, not certifications', () => {
  assert.equal(traces.totalCases, 3);
  assert.deepEqual(traces.traces.map(t => t.id), [461, 476, 511]);
  assert.equal(traces.independentlyCertified, 0);
  assert.equal(traces.liveSiteVerified, false);
  assert.equal(traces.ciNodeSuiteRun, false);
  for (const trace of traces.traces) {
    const candidate = queue.rows.find(row => row.id === trace.id);
    assert.ok(candidate, 'missing pending candidate #' + trace.id);
    assert.equal(trace.question, bank.cases[trace.id - 1].question);
    assert.equal(trace.sourceGuideUrl, candidate.sourceUrl);
    for (const flag of [
      'actualUiFeatureVerified', 'authenticatedBrowserTestRun',
      'tenantPermissionValidated', 'liveGuidePublished',
      'independentHumanReviewed', 'certified',
    ]) assert.equal(trace[flag], false, '#' + trace.id + ': ' + flag);
    assert.equal(trace.staticCodeObserved, true);
    assert.ok(trace.codeEvidence.length >= 3);
  }
});

test('Time Off UI anchors match source blob and exact line', () => {
  const cache = new Map();
  for (const trace of traces.traces) for (const ev of trace.codeEvidence) {
    assert.match(ev.path, /^app\/asistencia\/ausencias\/policy-configurator\.tsx$/);
    let item = cache.get(ev.path);
    if (!item) {
      const source = readFileSync(new URL('../' + ev.path, import.meta.url), 'utf8');
      const blobSha = createHash('sha1').update(
        'blob ' + Buffer.byteLength(source) + '\0' + source).digest('hex');
      item = { source, blobSha };
      cache.set(ev.path, item);
    }
    assert.equal(item.blobSha, ev.blobSha, 'source changed: ' + ev.path);
    const line = item.source.split('\n')[ev.matchedLine - 1]?.trim();
    assert.ok(line?.includes(ev.needle), '#' + trace.id + ' anchor missing');
    assert.equal(line.slice(0, 350), ev.sourceExcerpt,
      '#' + trace.id + ' source excerpt mismatch');
  }
});
