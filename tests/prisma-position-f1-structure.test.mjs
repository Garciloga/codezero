import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScenario, learnerView} from '../lib/detroid/engine.ts';
import {compileChapter, EMPTY_WORLD} from '../lib/prisma-evolution/narrative/compiler.ts';
import {positionArc} from '../lib/prisma-evolution/position-trees.ts';
import {F1_POSITIONS, f1SeasonArc, f1Chapters, f1Specs, f1Profile, f1CausalLinks, f1Manifest} from '../lib/prisma-evolution/position-content/client-operations/index.ts';
import {flagId, strainFlag} from '../lib/prisma-evolution/position-content/client-operations/builder.ts';

const ROLES = ['employee', 'team_leader', 'admin'], XP = ['new', 'practiced', 'senior'];

test('F1: exactly 150 new chapters, 30 per position, appended after the six untouched base chapters', () => {
  assert.equal(F1_POSITIONS.length, 5);
  let total = 0;
  for (const p of F1_POSITIONS) {
    const arc = f1SeasonArc(p);
    assert.equal(arc.length, 36, p);
    assert.deepEqual(arc.slice(0, 6), [...positionArc(p)], 'base chapters reused verbatim: ' + p);
    assert.deepEqual(arc.map(c => c.order), Array.from({length: 36}, (_, i) => i + 1));
    assert.equal(new Set(arc.map(c => c.key)).size, 36);
    assert.ok(arc.every(c => c.status === 'draft'), 'all content stays DRAFT');
    assert.ok(arc.every(c => c.seasonId === 'position-' + p));
    total += f1Chapters(p).length;
  }
  assert.equal(total, 150);
});

test('F1: every chapter compiles for every role and experience, with and without history', () => {
  for (const p of F1_POSITIONS) {
    const prof = f1Profile(p);
    const allFlags = [strainFlag(prof), ...f1CausalLinks(p).map(l => l.flag)];
    const heavy = {...EMPTY_WORLD, flags: allFlags, hooks: f1CausalLinks(p).map(l => ({id: l.hook, month: 12, summary: {'es-MX': 'x'}}))};
    for (const ch of f1Chapters(p)) for (const role of ROLES) for (const experience of XP) for (const world of [EMPTY_WORLD, heavy]) {
      const c = compileChapter(ch, {role, experience, world});
      validateScenario(c.scenario);
      // No dead ends: every non-terminal node keeps at least one choice with no resource gate.
      for (const n of c.scenario.nodes) if (!n.terminal) assert.ok(n.choices.some(x => !x.minimumMetrics), ch.key + ':' + n.id);
      const decisions = c.scenario.nodes.filter(n => !n.terminal && n.id !== 'legacy').length;
      assert.ok(decisions >= 3, 'three decision moments: ' + ch.key);
      assert.ok(c.scenario.nodes.at(-1).title.startsWith('Revisión posterior:'), 'post-review node: ' + ch.key);
    }
  }
});

test('F1: content is editorially distinct — no tree is a renamed copy of another', () => {
  const titles = new Set(), contexts = new Set(), fingerprints = new Set(), indicators = new Set();
  for (const p of F1_POSITIONS) {
    const specs = f1Specs(p);
    for (const s of specs) { assert.ok(!titles.has(s.title), 'dup title ' + s.title); titles.add(s.title); assert.ok(!contexts.has(s.context)); contexts.add(s.context); }
    const labels = specs.flatMap(s => [...s.open, ...s.conflict.options, ...s.closeOut.options].map(o => o.label));
    assert.ok(new Set(labels).size / labels.length > 0.9, 'label variety ' + p);
    assert.ok(specs.every(s => s.context.length >= 35 && s.unknowns.length === 2 && s.review.length > 20));
    fingerprints.add(JSON.stringify(specs.map(s => s.open.map(o => o.label))));
    for (const i of f1Profile(p).indicators) { assert.ok(!indicators.has(i)); indicators.add(i); }
  }
  assert.equal(titles.size, 150);
  assert.equal(fingerprints.size, 5);
  assert.equal(indicators.size, 10);
});

test('F1: causal contracts are real — every consumed flag is planted earlier, including long-range and base-arc links', () => {
  for (const p of F1_POSITIONS) {
    const prof = f1Profile(p), links = f1CausalLinks(p), specs = f1Specs(p);
    assert.ok(links.length >= 20, p + ' links ' + links.length);
    for (const l of links) { assert.ok(l.plantedAt.length && Math.min(...l.plantedAt) < l.consumedAt, l.flag); }
    assert.ok(links.some(l => l.fromBaseArc && l.consumedAt === 36), 'year end revisits base arc ' + p);
    assert.ok(links.filter(l => l.fromBaseArc).length >= 3, p);
    assert.ok(links.some(l => l.distance >= 15), 'long-range consequence ' + p);
    specs.forEach((s, i) => {
      const plants = [...s.open, ...s.conflict.options, ...s.closeOut.options].some(o => o.plant);
      assert.ok(plants || s.legacy || s.pressure, 'chapter ' + (i + 7) + ' has a causal relation');
    });
    // Every legacy node is an authored engine condition, not prose.
    for (const ch of f1Chapters(p)) {
      const legacy = ch.nodes.find(n => n.id === 'legacy');
      if (legacy) assert.ok(legacy.when?.flag && ch.nodes[0].choices.every(c => c.nextWhen?.[0]?.when.flag === legacy.when.flag));
      assert.ok(ch.outcomes?.some(o => o.carry.flags?.includes(strainFlag(prof))));
    }
    assert.equal(flagId(prof, 'debt_1'), p + '_debt_1');
  }
});

test('F1: future options are not revealed before they exist', () => {
  for (const p of F1_POSITIONS) for (const ch of f1Chapters(p)) {
    const c = compileChapter(ch, {role: 'employee', experience: 'new', world: EMPTY_WORLD});
    assert.ok(!c.scenario.nodes.some(n => n.id === 'legacy'), 'legacy hidden without history');
    const json = JSON.stringify(learnerView(c.scenario, []));
    for (const k of ['carry', 'flags', 'hooks', 'nextWhen', 'minimumMetrics', 'later', 'delta']) assert.ok(!json.includes('"' + k + '"'), k);
    assert.ok(!learnerView(c.scenario, []).choices.some(x => x.id === 'honor' || x.id === 'contain'));
  }
});

test('F1: manifest is draft, fictional and not job performance', () => {
  const m = f1Manifest();
  assert.equal(m.reduce((n, x) => n + x.newChapters, 0), 150);
  for (const x of m) { assert.equal(x.totalChapters, 36); assert.equal(x.notJobPerformance, true); assert.equal(x.basis, 'fictional_simulation');
    assert.ok(x.chapters.every(c => c.status === 'draft')); assert.deepEqual([...new Set(x.chapters.map(c => c.month))], [3,4,5,6,7,8,9,10,11,12]); }
  assert.ok(!JSON.stringify(m).match(/certif|ranking|desempeño laboral/i));
});
