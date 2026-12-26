import test from 'node:test';
import assert from 'node:assert/strict';
import {POSITION_TREE_KEYS, positionArc} from '../lib/prisma-evolution/position-trees.ts';
import {positionEditorManifest, positionSeason, positionContentFamily} from '../lib/prisma-evolution/position-content/registry.ts';
import {positionChronology,positionAnnualSummary} from '../lib/prisma-evolution/position-content/chronology.ts';
import {createSeasonService, memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {replaySeason} from '../lib/prisma-evolution/narrative/season-runtime.ts';

test('integration catalogs 16 distinct 36-chapter draft seasons, one per canonical role', () => {
  const manifest = positionEditorManifest();
  assert.equal(manifest.positions, 16);
  assert.equal(manifest.chapters, 576);
  assert.equal(manifest.monthsPerPosition, 12);
  assert.deepEqual(manifest.byPosition.map(x => x.position).sort(), [...POSITION_TREE_KEYS].sort());
  const families = new Set();
  const uniqueKeys = new Set();
  for (const position of POSITION_TREE_KEYS) {
    const arc = positionSeason(position);
    const base = positionArc(position);
    families.add(positionContentFamily(position));
    assert.equal(arc.length, 36, position);
    assert.deepEqual(arc.slice(0, 6), base, 'original six are unchanged: ' + position);
    assert.deepEqual(arc.map(ch => ch.order), Array.from({length: 36}, (_, i) => i + 1));
    assert.equal(new Set(arc.map(ch => ch.key)).size, 36);
    assert.ok(arc.every(ch => ch.status === 'draft'), 'OFF: ' + position);
    assert.ok(arc.every(ch => ch.seasonId === 'position-' + position));
    assert.equal(new Set(arc.map(ch => Math.ceil(ch.order / 3))).size, 12);
    arc.forEach(ch => { assert.ok(!uniqueKeys.has(ch.key)); uniqueKeys.add(ch.key); });
  }
  assert.deepEqual([...families].sort(), ['client-operations', 'commercial-leadership', 'technology-projects']);
  assert.equal(uniqueKeys.size, 576);
  assert.throws(() => positionSeason('invalid-position'), /UNKNOWN_POSITION/);
});

test('empty retrospective has no future titles, choices, nodes or metrics', () => {
  const view = positionChronology('developer', []);
  assert.equal(view.chaptersCompleted, 0);
  assert.equal(view.completionPercent, 0);
  assert.equal(view.finishedSeason, false);
  assert.equal(view.months.length, 12);
  assert.equal(view.historicalConnections.length, 0);
  assert.ok(view.months.every(month => month.chapters.length === 0 && month.simulationMetrics === null));
  const serialized = JSON.stringify(view);
  const future = positionSeason('developer').map(ch => ch.title['es-MX']);
  for (const title of future) assert.ok(!serialized.includes(title), 'no future spoilers');
});

async function simulate(position, limit = 300) {
  // Only unit-test copies are playable. The real catalog remains entirely draft.
  const arc = positionSeason(position).map(ch => ({...ch, status: 'approved'}));
  const repo = memoryRepository(), service = createSeasonService(arc, repo);
  let view = await service.start({attemptId: 'synthetic', actorId: 'user-1', role: 'employee', experience: 'practiced'});
  let n = 0, first = null;
  while (!view.finishedArc && n < limit) {
    const option = view.node.choices[0];
    assert.ok(option, position + ': missing available option at ' + view.chapter.order + '/' + view.node.node);
    view = await service.decide('synthetic', 'user-1', view.revision, {
      requestId: 'c' + n++, node: view.node.node, choice: option.id,
      reason: 'Analizo el contexto y documento por qué esta alternativa protege el caso.',
      confidence: 60, assistance: 'independent',
    });
    if (!first && view.chapter.order >= 2) {
      const row = await repo.load('synthetic');
      first = positionChronology(position, replaySeason(arc, row));
    }
  }
  assert.ok(view.finishedArc, position + ': did not complete in ' + limit + ' decisions');
  const attempt = await repo.load('synthetic');
  return {first, view: positionChronology(position, replaySeason(arc, attempt))};
}

test('personal history follows completed events across all three integrated content families', async () => {
  for (const position of ['customer_support','account_manager','developer']) {
    const {first,view} = await simulate(position);
    assert.equal(view.chaptersTotal, 36);
    assert.equal(view.chaptersCompleted, 36);
    assert.equal(view.completionPercent, 100);
    assert.equal(view.finishedSeason, true);
    assert.ok(view.decisions > 36);
    assert.equal(view.months.length, 12);
    assert.ok(view.months.every(m => m.monthCompleted && m.chaptersCompleted === 3));
    assert.ok(view.months.every(m => m.chapters.every(c => c.decisions.length > 0)));
    assert.equal(view.notCompetencyEvidence, true);
    assert.equal(view.notJobPerformance, true);
    const summary=positionAnnualSummary(view);
    assert.equal(summary.length,5);
    assert.ok(summary.some(x=>x.includes('historial') || x.includes('conexiones causales')));
    assert.ok(!summary.some(x=>/despido|promoci[oó]n|contrataci[oó]n/i.test(x)));
    assert.throws(()=>positionAnnualSummary(first),/YEAR_INCOMPLETE/);
    assert.equal(first.months.reduce((n,m) => n + m.chapters.length, 0), 1);
    assert.equal(first.months.filter(m => m.chapters.length > 0).length, 1);
    assert.throws(() => positionChronology('onboarding', [{chapter: {key: 'position-developer-s1', order: 1}, state: {finished: true}}]), /INVALID_POSITION_HISTORY/);
  }
});
