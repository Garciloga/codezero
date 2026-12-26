import test from 'node:test';
import assert from 'node:assert/strict';
import {learnerView} from '../lib/detroid/engine.ts';
import {compileChapter,EMPTY_WORLD} from '../lib/prisma-evolution/narrative/compiler.ts';
import {createSeasonService,memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {projectCausalGraph} from '../lib/prisma-evolution/causal-graph.ts';
import {F3_POSITIONS,f3Arc,f3Chapters,f3Manifest,f3LearningProjection,f3AggregateProjection} from '../lib/prisma-evolution/position-content/technology-projects/index.ts';
import {simulate} from './prisma-position-f3-harness.mjs';

test('DRAFT content cannot start or replay through the season service', async () => {
  for (const p of F3_POSITIONS) {
    const svc = createSeasonService(f3Arc(p), memoryRepository());
    await assert.rejects(svc.start({attemptId: 'x', actorId: 'o', role: 'employee', experience: 'new'}), /CHAPTER_NOT_PLAYABLE/);
  }
  assert.ok(f3Manifest().every(m => m.status === 'draft'));
  assert.ok(!JSON.stringify(f3Manifest()).match(/"status":"(approved|published)"/));
});

test('learner view never leaks future nodes, flags, hooks, carries or gated recovery paths', () => {
  const forbidden = ['flags','hooks','carry','later','minimumMetrics','nextWhen','when','delta','.watch','_debt_'];
  for (const p of F3_POSITIONS) for (const ch of f3Chapters(p)) {
    const view = learnerView(compileChapter(ch, {role: 'employee', experience: 'senior', world: EMPTY_WORLD}).scenario, []);
    const json = JSON.stringify(view);
    for (const f of forbidden) assert.ok(!json.includes(f === '.watch' || f === '_debt_' ? f : '"' + f + '"'), ch.key + ' leaks ' + f);
    assert.deepEqual(view.choices.map(c => c.id).sort(), ['expedite','negotiate','rigor']);
  }
});

test('causal graph exposes only decisions already made and pending counts without summaries', async () => {
  const {played} = await simulate('pre_sales', 'fast');
  const partial = played.slice(0, 10);
  const g = projectCausalGraph(partial);
  assert.ok(g.nodes.every(n => n.stage <= 10));
  const json = JSON.stringify(g);
  assert.ok(!json.includes('summary') && !json.includes('volverá a requerir'));
  assert.ok(g.pendingByMonth.every(x => Object.keys(x).sort().join() === 'count,month'));
});

test('learning projection measures completion, complexity, decisions, resolved consequences and reasoning evidence', async () => {
  const careful = f3LearningProjection('tech_support_l2', (await simulate('tech_support_l2', 'careful')).played);
  const fast = f3LearningProjection('tech_support_l2', (await simulate('tech_support_l2', 'fast', {reason: 'Prioricé la cola.'})).played);
  assert.equal(careful.levels.length, 6);
  assert.ok(fast.deferred > 0 && fast.openThreads > 0);
  assert.equal(careful.delayedConsequencesFaced, 0, 'careful path never meets its own shortcuts');
  assert.ok(careful.levels.every(l => l.substantiatedReasonShare === 100));
  assert.ok(fast.levels.every(l => l.substantiatedReasonShare === 0));
  assert.equal(careful.notJobPerformance, true);
  assert.equal(careful.notCompetencyEvidence, true);
  assert.throws(() => f3LearningProjection('developer', [{chapter: {key: 'nope'}}]), /INVALID_F3_HISTORY/);
});

test('aggregate projection suppresses cells under five and refuses mixed organizations', async () => {
  const row = f3LearningProjection('project_manager', (await simulate('project_manager', 'partial')).played);
  const rows = Array.from({length: 5}, () => ({...row, organizationId: 'org-a'}));
  assert.deepEqual(f3AggregateProjection('org-a', rows.slice(0, 4)), []);
  const agg = f3AggregateProjection('org-a', rows);
  assert.equal(agg.length, 1);
  assert.equal(agg[0].participants, 5);
  assert.equal(agg[0].comparisonIsNotRanking, true);
  assert.ok(!JSON.stringify(agg).match(/events|choice|reason|organizationId/));
  assert.throws(() => f3AggregateProjection('org-b', rows), /INVALID_ANALYTICS_SCOPE/);
  assert.throws(() => f3LearningProjection('customer_support', []), /UNKNOWN_F3_POSITION/);
});
