import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const trace = JSON.parse(readFileSync(
  new URL('../docs/nara/NARA_PRIVACY_BILLING_ACCESS_SOURCE_TRACES.json', import.meta.url), 'utf8'));
const queue = JSON.parse(readFileSync(
  new URL('../docs/nara/NARA_CANDIDATE_EVIDENCE_QUEUE.json', import.meta.url), 'utf8'));
const bank = JSON.parse(readFileSync(
  new URL('../docs/nara/customer-questions-1000.json', import.meta.url), 'utf8'));

test('privacy, seats, organization history, and Nara citations have source traces without autoapproval', () => {
  assert.equal(trace.totalCases, 4);
  assert.deepEqual(trace.traces.map(t => t.id), [907, 927, 175, 787]);
  assert.equal(trace.independentlyCertified, 0);
  assert.equal(trace.liveSiteVerified, false);
  assert.equal(trace.ciNodeSuiteRun, false);
  for (const row of trace.traces) {
    const candidate = queue.rows.find(q => q.id === row.id);
    assert.ok(candidate, 'missing unresolved candidate ' + row.id);
    assert.equal(row.question, bank.cases[row.id - 1].question);
    assert.equal(row.sourceGuideUrl, candidate.sourceUrl);
    assert.equal(row.staticCodeObserved, true);
    assert.ok(row.codeEvidence.length >= 4);
    for (const key of [
      'actualUiFeatureVerified', 'authenticatedBrowserTestRun',
      'tenantPermissionValidated', 'liveGuidePublished',
      'independentHumanReviewed', 'certified',
    ]) assert.equal(row[key], false, '#' + row.id + ' ' + key);
  }
});

test('each supporting UI or API code excerpt matches its current Git blob and exact line', () => {
  const files = new Map();
  for (const row of trace.traces) for (const evidence of row.codeEvidence) {
    assert.match(evidence.path, /^(?:app|lib)\//);
    let item = files.get(evidence.path);
    if (!item) {
      const source = readFileSync(new URL('../' + evidence.path, import.meta.url), 'utf8');
      const sha = createHash('sha1')
        .update('blob ' + Buffer.byteLength(source) + '\0' + source).digest('hex');
      item = { source, sha };
      files.set(evidence.path, item);
    }
    assert.equal(item.sha, evidence.blobSha, 'changed code source ' + evidence.path);
    const line = item.source.split('\n')[evidence.matchedLine - 1]?.trim();
    assert.ok(line?.includes(evidence.needle), 'missing evidence #' + row.id + ' ' + evidence.path);
    assert.equal(line.slice(0, 350), evidence.sourceExcerpt, 'excerpt mismatch #' + row.id);
  }
});
