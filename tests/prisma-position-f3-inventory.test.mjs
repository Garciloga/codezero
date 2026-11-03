import test from 'node:test';
import assert from 'node:assert/strict';
import {validateScenario} from '../lib/detroid/engine.ts';
import {compileChapter,EMPTY_WORLD} from '../lib/prisma-evolution/narrative/compiler.ts';
import {chapterFingerprint} from '../lib/prisma-evolution/narrative/season-runtime.ts';
import {positionArc} from '../lib/prisma-evolution/position-trees.ts';
import {F3_POSITIONS,F3_ARC_LENGTH,f3Arc,f3Chapters,f3Manifest,levelOf,monthOf} from '../lib/prisma-evolution/position-content/technology-projects/index.ts';
import {F3_CONTENT_VERSION} from '../lib/prisma-evolution/position-content/technology-projects/builder.ts';
import {readFileSync} from 'node:fs';

const LOCK = JSON.parse(readFileSync(new URL('../lib/prisma-evolution/position-content/technology-projects/fingerprints.json', import.meta.url)));

test('exactly 180 additional chapters: 30 per position, orders 7–36, all DRAFT', () => {
  const all = F3_POSITIONS.flatMap(p => f3Chapters(p));
  assert.equal(F3_POSITIONS.length, 6);
  assert.equal(all.length, 180);
  assert.equal(new Set(all.map(c => c.key)).size, 180);
  for (const p of F3_POSITIONS) {
    const arc = f3Arc(p);
    assert.equal(arc.length, F3_ARC_LENGTH);
    assert.deepEqual(arc.map(c => c.order), Array.from({length: 36}, (_, i) => i + 1));
    assert.ok(arc.every(c => c.status === 'draft'), 'no chapter is published accidentally');
    assert.ok(arc.every(c => c.seasonId === 'position-' + p));
  }
});

test('the six PR #432 stages are an untouched prefix of every arc', () => {
  for (const p of F3_POSITIONS) {
    const base = positionArc(p), arc = f3Arc(p);
    base.forEach((ch, i) => assert.equal(chapterFingerprint(arc[i]), chapterFingerprint(ch)));
  }
});

test('levels and months progress: six levels × six chapters, twelve months × three chapters', () => {
  const counts = {};
  for (let o = 1; o <= 36; o++) counts[levelOf(o)] = (counts[levelOf(o)] ?? 0) + 1;
  assert.deepEqual(counts, {1: 6, 2: 6, 3: 6, 4: 6, 5: 6, 6: 6});
  assert.equal(monthOf(36), 12);
  for (const p of F3_POSITIONS) for (const ch of f3Chapters(p)) {
    const ids = ch.nodes.map(n => n.id), L = levelOf(ch.order);
    assert.equal(ids.includes('conflict'), L >= 4, ch.key + ' contradictory diagnoses from level 4');
    assert.equal(ids.includes('parallel'), L >= 5, ch.key + ' simultaneous incidents from level 5');
    assert.equal(ids.includes('strategy'), L >= 6, ch.key + ' multiple defensible strategies at level 6');
    assert.ok(ch.initial.capacity === 72 - 4 * L, 'resources shrink with level');
  }
});

test('every chapter compiles and validates for every role × experience × relevant world (no cycles)', () => {
  let compiled = 0;
  for (const p of F3_POSITIONS) for (const ch of f3Chapters(p)) {
    const flags = [...new Set(ch.nodes.flatMap(n => JSON.stringify(n.when ?? {}).match(/"flag":"([^"]+)"/g) ?? []).map(s => s.slice(8, -1)))];
    for (const world of [EMPTY_WORLD, {...EMPTY_WORLD, flags}]) for (const role of ['employee','team_leader','admin']) for (const experience of ['new','practiced','senior']) {
      const c = compileChapter(ch, {role, experience, world});
      validateScenario(c.scenario); // throws SCENARIO_CYCLE on any cycle
      assert.ok(c.scenario.nodes.some(n => n.terminal));
      assert.equal(c.scenario.version, F3_CONTENT_VERSION);
      compiled++;
    }
  }
  assert.equal(compiled, 180 * 2 * 9);
});

test('content is role-specific: no duplicated titles, situations or opening actions across positions', () => {
  const titles = new Set(), actions = new Set(), metrics = new Set();
  for (const p of F3_POSITIONS) {
    const chs = f3Chapters(p);
    metrics.add(Object.keys(chs[0].initial).slice(-2).join('/'));
    for (const ch of chs) {
      titles.add(ch.nodes[0].title['es-MX']);
      for (const c of ch.nodes[0].choices) actions.add(c.label['es-MX']);
    }
  }
  assert.equal(titles.size, 180);
  assert.ok(actions.size >= 180 * 3 - 6, 'opening actions are authored, not token-swapped (' + actions.size + ')');
  assert.equal(metrics.size, 6, 'six distinct indicator pairs');
});

test('causal plan: every plant before the year-end window has a later echo; every echo has an earlier cause', () => {
  for (const m of f3Manifest()) {
    const by = Object.fromEntries(m.chapters.map(c => [c.order, c]));
    for (const c of m.chapters) {
      if (c.plants && c.order < 31) assert.ok(m.chapters.some(x => x.order > c.order && x.echoes === c.plants), m.position + ' orphan plant ' + c.order);
      if (c.echoes && c.echoes !== 'O') assert.ok(m.chapters.some(x => x.order < c.order && x.plants === c.echoes), m.position + ' orphan echo ' + c.order);
    }
    assert.equal(by[7].echoes, 'O', 'chapter 7 links back to PR #432 stage debts');
  }
});

test('versioning: content fingerprints match the lock (bump contentVersion to change content)', () => {
  const current = Object.fromEntries(F3_POSITIONS.flatMap(p => f3Chapters(p)).map(c => [c.key + '@' + c.contentVersion, chapterFingerprint(c)]));
  assert.deepEqual(current, LOCK);
});
