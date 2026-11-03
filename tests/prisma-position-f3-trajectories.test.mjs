import test from 'node:test';
import assert from 'node:assert/strict';
import {replaySeason} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {createSeasonService,memoryRepository} from '../lib/prisma-evolution/narrative/season-service.ts';
import {projectCausalGraph,graphWindow} from '../lib/prisma-evolution/causal-graph.ts';
import {positionArc} from '../lib/prisma-evolution/position-trees.ts';
import {F3_POSITIONS,f3LearningProjection,continueIntoF3} from '../lib/prisma-evolution/position-content/technology-projects/index.ts';
import {simulate,visited,approved} from './prisma-position-f3-harness.mjs';

test('all six positions finish 36 chapters under three different policies (no dead ends)', async () => {
  for (const p of F3_POSITIONS) for (const policy of ['careful','fast','partial']) {
    const {played} = await simulate(p, policy);
    assert.equal(played.length, 36, p + ':' + policy);
    assert.ok(played.every(x => x.state.finished));
    const proj = f3LearningProjection(p, played);
    assert.equal(proj.completionPercent, 100);
    assert.equal(proj.complexityExposure, proj.maxComplexity);
    assert.equal(proj.basis, 'fictional_simulation');
  }
});

test('developer example: a skipped critical test in month 3 resurfaces in later months until repaired', async () => {
  const fast = await simulate('developer', 'fast');
  for (const order of [8, 13, 21, 30, 36]) assert.ok(visited(fast.played, order, 'echo', 'defer'), 'echo at ' + order);
  const g = projectCausalGraph(fast.played);
  const stageOf = id => g.nodes.find(n => n.id === id)?.stage;
  assert.ok(g.edges.some(e => e.kind === 'carry' && e.crossChapter && stageOf(e.from) === 7 && stageOf(e.to) === 8), 'month-3 shortcut → next chapter');
  assert.ok(g.edges.some(e => e.kind === 'carry' && e.crossChapter && stageOf(e.to) === 36 && stageOf(e.from) <= 35), 'year-end strategy linked to history');
  const careful = await simulate('developer', 'careful');
  for (const order of [8, 13, 21, 30, 36]) assert.ok(visited(careful.played, order, 'dividend'), 'dividend at ' + order);
});

test('repairing in chapter 8 changes the rest of the year; the story depends on executed decisions', async () => {
  const repairOnce = await simulate('developer', 'fast', {override: (v, ids) => v.chapter.order === 8 && ids.includes('repair') ? 'repair' : null});
  assert.ok(visited(repairOnce.played, 8, 'echo', 'repair'));
  // thread A was replanted at 15 by the fast policy, so 13 shows the dividend and 21 the echo again
  assert.ok(visited(repairOnce.played, 13, 'dividend'));
  assert.ok(visited(repairOnce.played, 21, 'echo'));
  const contain = await simulate('developer', 'fast', {override: (v, ids) => v.chapter.order === 8 && ids.includes('contain') ? 'contain' : null});
  assert.ok(contain.played[7].worldAfter.flags.includes('developer.A.watch'), 'partial recovery leaves a watch flag');
  assert.ok(visited(contain.played, 13, 'echo'), 'partial containment still resurfaces');
  const sig = r => r.played.map(p => p.compiled.variant).join();
  assert.notEqual(sig(repairOnce), sig(contain));
});

test('corrections append new events; earlier chapters and commands are never rewritten', async () => {
  const before = await simulate('tech_support_l3', 'fast', {override: (v, ids) => v.chapter.order === 8 ? null : null});
  const after = await simulate('tech_support_l3', 'fast', {override: (v, ids) => v.chapter.order === 8 && ids.includes('repair') ? 'repair' : null});
  for (let i = 0; i < 7; i++) {
    assert.deepEqual(after.attempt.runs[i].commands.map(c => c.choice), before.attempt.runs[i].commands.map(c => c.choice));
    assert.deepEqual(after.played[i].state.events.map(e => e.after), before.played[i].state.events.map(e => e.after));
  }
  const repair = after.played[7].state.events.find(e => e.node === 'echo');
  assert.equal(repair.choice, 'repair');
  assert.ok(!after.played[7].worldAfter.flags.includes('tech_support_l3.A'));
  assert.ok(after.played[6].worldAfter.flags.includes('tech_support_l3.A'), 'history still shows the original shortcut');
});

test('deterministic reconstruction: replay of stored commands yields identical states, worlds and graph', async () => {
  for (const p of F3_POSITIONS) {
    const {arc, attempt, played} = await simulate(p, 'partial');
    const again = replaySeason(arc, structuredClone(attempt));
    assert.deepEqual(again.map(x => x.state), played.map(x => x.state));
    assert.deepEqual(again.at(-1).worldAfter, played.at(-1).worldAfter);
    assert.deepEqual(projectCausalGraph(again), projectCausalGraph(played));
  }
});

test('the six trees diverge in problems, actions and indicators', async () => {
  const runs = await Promise.all(F3_POSITIONS.map(p => simulate(p, 'fast')));
  const metricSets = runs.map(r => Object.keys(r.played.at(-1).state.metrics).sort().join());
  assert.equal(new Set(metricSets).size, 6);
  const labels = runs.map(r => r.played.slice(6).map(x => x.compiled.scenario.nodes[0].choices.map(c => c.label).join('|')).join('\n'));
  assert.equal(new Set(labels).size, 6);
});

test('compatibility: attempts stored against the PR #432 six-stage arc replay unchanged in the 36-chapter arc', async () => {
  const base = approved(positionArc('project_manager'));
  const repo = memoryRepository(), svc = createSeasonService(base, repo);
  let v = await svc.start({attemptId: 'legacy', actorId: 'o', role: 'employee', experience: 'new'}); let n = 0;
  while (!v.finishedArc) v = await svc.decide('legacy', 'o', v.revision, {requestId: 'l' + n++, node: v.node.node, choice: v.node.choices.at(-1).id, reason: 'Registro histórico previo.', confidence: 50, assistance: 'independent'});
  const legacy = await repo.load('legacy');
  const oldReplay = replaySeason(base, legacy);
  const {arc} = await simulate('project_manager', 'careful');
  const newReplay = replaySeason(arc, legacy);
  assert.deepEqual(newReplay.map(x => x.state), oldReplay.map(x => x.state));
  assert.deepEqual(newReplay.at(-1).worldAfter, oldReplay.at(-1).worldAfter);
  // The legacy attempt continues into chapter 7 and its stage debts feed the first F3 echo.
  const svc2 = createSeasonService(arc, repo);
  const view = await svc2.view('legacy', 'o');
  assert.equal(view.chapter.order, 6);
  assert.equal(view.chapter.of, 36);
  // Server-side continuation appends run 7 without touching stored runs, then the shared service plays on.
  const cont = continueIntoF3('project_manager', legacy, arc);
  assert.deepEqual(cont.runs.slice(0, 6), legacy.runs);
  await repo.save({...cont, revision: legacy.revision + 1}, legacy.revision);
  let v2 = await svc2.view('legacy', 'o'); let m = 0;
  assert.equal(v2.chapter.order, 7);
  while (!v2.finishedArc) v2 = await svc2.decide('legacy', 'o', v2.revision, {requestId: 'k' + m++, node: v2.node.node, choice: v2.node.choices[0].id, reason: 'Continuación del intento histórico.', confidence: 50, assistance: 'independent'});
  const full = replaySeason(arc, await repo.load('legacy'));
  assert.equal(full.length, 36);
  assert.ok(full[6].state.events.some(e => e.node === 'echo' || e.node === 'dividend'), 'stage debts reach chapter 7');
  assert.throws(() => continueIntoF3('project_manager', {...legacy, runs: []}), /NOTHING_TO_CONTINUE|CHAPTER/);
});

test('large graph performance: six full arcs project and window within budget', async () => {
  const runs = await Promise.all(F3_POSITIONS.map(p => simulate(p, 'fast')));
  const t0 = performance.now();
  let nodes = 0, edges = 0;
  for (let i = 0; i < 5; i++) for (const r of runs) { const g = projectCausalGraph(r.played); nodes += g.nodes.length; edges += g.edges.length;
    const w = graphWindow(g, {fromStage: 19, toStage: 36, limit: 120}); assert.ok(w.nodes.length <= 120); }
  const ms = performance.now() - t0;
  assert.ok(nodes >= 5 * 6 * 120, 'graphs are large: ' + nodes + ' nodes, ' + edges + ' edges');
  assert.ok(ms < 3000, 'projection took ' + Math.round(ms) + 'ms');
});
