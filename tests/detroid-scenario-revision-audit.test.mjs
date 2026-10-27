import test from 'node:test';
import assert from 'node:assert/strict';
import {auditScenarioRevision,previewScenarioRevision} from '../lib/detroid/scenario-revision-audit.ts';
import {FIRST_CHAPTER} from '../lib/detroid/campaign.ts';

const clone = value => structuredClone(value);
const revision = (edit = () => {}) => {
  const original = clone(FIRST_CHAPTER);
  const candidate = clone(original);
  candidate.version += 1;
  edit(candidate);
  return [original, candidate];
};

test('changed copy requires a new scenario version; reports safe, text-free affected IDs', () => {
  const [oldScenario, candidate] = revision(c => { c.nodes[0].title = 'Updated prompt'; });
  const audit = auditScenarioRevision(oldScenario,candidate);
  assert.deepEqual(audit.blockers, []);
  assert.equal(audit.eligibleForNewReview, true);
  assert.equal(audit.contentChanged, true);
  assert.deepEqual(audit.diff.nodeIdsChanged, ['request']);
  assert.deepEqual(audit.diff.nodeIdsWithCopyChanges, ['request']);
  assert.deepEqual(audit.diff.nodeIdsWithFlowChanges, []);
  assert.ok(!JSON.stringify(audit).includes('Updated prompt'));
  const preview=previewScenarioRevision(oldScenario,candidate);
  assert.equal(preview.readyForHumanReview, true);
  assert.equal(preview.automaticallyPublished, false);
  assert.equal(preview.requiresHumanApproval, true);
});

test('same-version mutation cannot replace an existing attempt scenario', () => {
  const [oldScenario, candidate] = revision(c => { c.nodes.find(n=>n.id==='commitment').choices[0].next='close'; });
  candidate.version = oldScenario.version;
  const audit=auditScenarioRevision(oldScenario,candidate);
  assert.deepEqual(audit.blockers,['VERSION_REUSE_WITH_CHANGES']);
  assert.equal(audit.eligibleForNewReview,false);
  assert.deepEqual(audit.diff.nodeIdsWithFlowChanges,['commitment']);
});

test('older version, changed identity and unchanged new version each get distinct diagnostics', () => {
  const [oldScenario, candidate] = revision();
  const unchanged=auditScenarioRevision(oldScenario,candidate);
  assert.deepEqual(unchanged.warnings,['VERSION_BUMP_WITHOUT_CHANGES']);
  assert.equal(unchanged.eligibleForNewReview,false);
  candidate.version=oldScenario.version;
  assert.equal(auditScenarioRevision(oldScenario,candidate).contentChanged,false);
  candidate.version=0;
  assert.throws(()=>auditScenarioRevision(oldScenario,candidate),/INVALID_SCENARIO/);
  candidate.version=oldScenario.version;
  const higher=clone(oldScenario);higher.version=3;
  assert.deepEqual(auditScenarioRevision(higher,candidate).blockers,['VERSION_REGRESSION']);
  candidate.id='different-case';
  assert.deepEqual(auditScenarioRevision(oldScenario,candidate).blockers,['SCENARIO_ID_CHANGED','VERSION_REUSE_WITH_CHANGES']);
});

test('reordering nodes counts as a change, reordering object keys does not', () => {
  const [previous,candidate] = revision();
  candidate.nodes.reverse();
  const audit=auditScenarioRevision(previous,candidate);
  assert.equal(audit.diff.nodeOrderChanged,true);
  assert.deepEqual(audit.diff.nodeIdsChanged,[]);
  const reordered=clone(previous);reordered.initial={risk:20,budget:100,capacity:60,trust:50};
  const identical=auditScenarioRevision(previous,reordered);
  assert.equal(identical.contentChanged,false);
  assert.deepEqual(identical.blockers,[]);
});

test('metric and deferred-effect changes are detected independently of copy', () => {
  const [original,candidate]=revision(c=>{
    c.initial.risk=21;
    c.nodes[0].choices[1].later[0].delta.risk=25;
  });
  const audit=auditScenarioRevision(original,candidate);
  assert.equal(audit.diff.initialMetricsChanged,true);
  assert.deepEqual(audit.diff.nodeIdsWithMetricChanges,['request']);
  assert.deepEqual(audit.diff.nodeIdsWithCopyChanges,[]);
});

test('new scenario node IDs and changes to future schema metadata are versioned', () => {
  const [original,candidate]=revision(c=>{
    c.metadata={rubric:'v2'};
    c.nodes.find(n=>n.id==='review').choices[0].next='extra';
    c.nodes.push({id:'extra',title:'Extra',choices:[{id:'done',label:'Done',next:'close',delta:{}}]});
  });
  const audit=auditScenarioRevision(original,candidate);
  assert.deepEqual(audit.diff.nodeIdsAdded,['extra']);
  assert.deepEqual(audit.diff.nodeIdsRemoved,[]);
  assert.equal(audit.diff.otherScenarioFieldsChanged,true);
  assert.equal(audit.eligibleForNewReview,true);
});

test('non-JSON extension cannot evade version integrity through omitted JSON fields', () => {
  const [original,candidate]=revision(c=>{c.editorHint=undefined;});
  assert.throws(()=>auditScenarioRevision(original,candidate),/NON_JSON_SCENARIO_VALUE/);
  candidate.editorHint=()=>42;
  assert.throws(()=>auditScenarioRevision(original,candidate),/NON_JSON_SCENARIO_VALUE/);
  const cyclic={}; cyclic.self=cyclic;candidate.editorHint=cyclic;
  assert.throws(()=>auditScenarioRevision(original,candidate),/CYCLIC_SCENARIO_VALUE/);
});

test('preview blocks impossible deferred effects even with a correct version bump', () => {
  const [oldScenario,candidate] = revision(c=>{
    c.nodes.find(n=>n.id==='request').choices.find(o=>o.id==='promise').later[0].at='findings';
  });
  const preview=previewScenarioRevision(oldScenario,candidate);
  assert.equal(preview.revision.eligibleForNewReview,true);
  assert.equal(preview.editorial.hasBlockingIssues,true);
  assert.equal(preview.readyForHumanReview,false);
});

test('audit is read-only, stable and does not emit learner data', () => {
  const [oldScenario,candidate] = revision(c => { c.nodes[0].title='Review case carefully'; });
  const before=JSON.stringify([oldScenario,candidate]);
  const audit=auditScenarioRevision(oldScenario,candidate);
  assert.equal(JSON.stringify([oldScenario,candidate]),before);
  assert.deepEqual(auditScenarioRevision(oldScenario,candidate),audit);
  for(const field of ['competencyLevel','jobFit','learner','employee','promotion','riskScore'])
    assert.ok(!Object.hasOwn(audit,field));
});
