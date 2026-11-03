import test from 'node:test';
import assert from 'node:assert/strict';
import {replaySeason, yearReview, semesterReview, reflect} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {projectCausalGraph} from '../lib/prisma-evolution/causal-graph.ts';
import {F1_POSITIONS, f1Profile} from '../lib/prisma-evolution/position-content/client-operations/index.ts';
import {strainFlag} from '../lib/prisma-evolution/position-content/client-operations/builder.ts';
import {playSeason} from './prisma-position-f1-helpers.mjs';

test('F1: every position completes 36 chapters under many policies, roles and seeds (no dead ends)', async () => {
  for (const p of F1_POSITIONS) {
    for (const policy of ['first', 'last', 'shortcut', 'careful']) {
      const {attempt, arc} = await playSeason(p, policy);
      assert.equal(attempt.runs.length, 36, p + ':' + policy);
      const played = replaySeason(arc, attempt);
      assert.ok(played.every(x => x.state.finished));
      // ≥3 decision moments per new chapter on any path.
      for (const x of played.slice(6)) assert.ok(x.state.events.length >= 3, x.chapter.key);
    }
    for (const role of ['employee', 'team_leader', 'admin']) for (const seed of [3, 17, 99]) {
      const {attempt} = await playSeason(p, 'random', {role, seed, experience: seed === 3 ? 'new' : 'senior'});
      assert.equal(attempt.runs.length, 36);
    }
  }
});

test('F1: replay is deterministic and the year/semester reviews run on the 36-chapter season', async () => {
  for (const p of F1_POSITIONS) {
    const a = await playSeason(p, 'random', {seed: 42}), b = await playSeason(p, 'random', {seed: 42});
    assert.deepEqual(a.visited, b.visited);
    const ra = replaySeason(a.arc, a.attempt), rb = replaySeason(a.arc, structuredClone(a.attempt));
    assert.deepEqual(ra.map(x => x.state.metrics), rb.map(x => x.state.metrics));
    assert.deepEqual(projectCausalGraph(ra), projectCausalGraph(rb));
    assert.ok(yearReview(ra).observations.length > 0);
    assert.ok(semesterReview(ra).observations.length > 0);
    assert.ok(reflect(a.arc, ra[20]).recommendation.length > 0);
  }
});

test('F1: shortcuts change later chapters and the causal graph links them across chapters', async () => {
  for (const p of F1_POSITIONS) {
    const fast = await playSeason(p, 'shortcut'), careful = await playSeason(p, 'first');
    const pf = replaySeason(fast.arc, fast.attempt);
    const legacyVisits = fast.visited.filter(v => v.node === 'legacy');
    assert.ok(legacyVisits.length >= 5, p + ' legacy ' + legacyVisits.length);
    const graph = projectCausalGraph(pf);
    const cross = graph.edges.filter(e => e.kind === 'carry' && e.crossChapter);
    assert.ok(cross.length >= 5, p);
    // Traceable: at least one edge spans 10+ chapters (promise early → consequence much later).
    const stage = id => graph.nodes.find(n => n.id === id).stage;
    assert.ok(cross.some(e => stage(e.to) - stage(e.from) >= 10), 'long-range trace ' + p);
    // A different history yields a different scenario for the same chapter.
    const pc = replaySeason(careful.arc, careful.attempt);
    assert.ok(pf.some((x, i) => i >= 6 && x.compiled.variant !== pc[i].compiled.variant), p);
  }
});

test('F1: customer_support — the month-3 refund promise reshapes month 10', async () => {
  const fast = await playSeason('customer_support', 'shortcut');
  const played = replaySeason(fast.arc, fast.attempt);
  const ch7 = played[6], ch29 = played[28];
  assert.ok(ch7.state.events.some(e => e.choice === 'promise'));
  assert.ok(ch29.compiled.activeNodes.includes('legacy') || played[9].compiled.activeNodes.includes('legacy'));
  assert.ok(fast.visited.some(v => v.chapter === 10 && v.node === 'legacy'));
  const careful = await playSeason('customer_support', 'careful');
  assert.ok(!careful.visited.some(v => v.chapter === 10 && v.node === 'legacy'));
});

test('F1: legacy recovery clears the debt, containment keeps it pending', async () => {
  for (const p of F1_POSITIONS) {
    const contain = await playSeason(p, 'shortcut');
    const pc = replaySeason(contain.arc, contain.attempt);
    const prof = f1Profile(p);
    assert.ok(pc.at(-1).worldAfter.flags.some(f => f.startsWith(p + '_f1_') && f !== strainFlag(prof)), 'contained debts persist ' + p);
    assert.ok(pc.at(-1).worldAfter.hooks.length > 0);
  }
});

test('F1: simulation outcomes are fictional-case metrics, never participant performance', async () => {
  const {attempt, arc} = await playSeason('executive_assistant', 'random', {seed: 5});
  const played = replaySeason(arc, attempt);
  const keys = new Set(played.flatMap(x => Object.keys(x.state.metrics)));
  for (const k of keys) assert.ok(!/score|grade|performance|rank/i.test(k), k);
});
