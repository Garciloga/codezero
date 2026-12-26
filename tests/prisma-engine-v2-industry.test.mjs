import test from 'node:test';
import assert from 'node:assert/strict';
import {SCENARIOS_V2, LISTED_SCENARIOS, INDUSTRIES, SITUATION_AFTER_DECISION, industryErrors, scenarioById, startGame, choose,
  timeout, availableOptions, replayGame, reachableCloses, debrief, situationOf, timeLimitFor} from '../lib/prisma-engine-v2/index.ts';
import {actionsOf} from '../lib/prisma-engine-v2/analysis.ts';
import {createAttemptService, memoryAttemptRepository, TIMER_GRACE_MS} from '../lib/prisma-engine-v2/attempts.ts';

const s = scenarioById('cs-renovacion-en-riesgo');
const cfg = (over = {}) => ({seed: 5, archetype: 'analitico', industry: 'salud', difficulty: 'senior', situations: true, ...over});
const firstTwo = st => ['escuchar', 'taller'].reduce((x, o) => choose(s, x, o, {events: false}), st);

test('cada industria tiene situaciones propias válidas, bilingües, con costos y sin choque de ids', () => {
  assert.deepEqual(industryErrors(SCENARIOS_V2), []);
  for (const i of INDUSTRIES) assert.ok(i.situations.length >= 2, i.key);
});

test('compatibilidad: sin la bandera, la simulación es idéntica a la de antes (no hay situación ni cambia el sorteo)', () => {
  const old = startGame(s, {seed: 9, archetype: 'analitico', industry: 'salud', difficulty: 'senior'});
  assert.equal(old.situation, null);
  const withSit = startGame(s, {...cfg({seed: 9})});
  assert.deepEqual(withSit.world, old.world, 'el mundo oculto no cambia');
  let st = firstTwo(old);
  assert.equal(st.interrupt, false);
});

test('la situación aparece tras la segunda decisión, es de la industria elegida y no mueve el nodo', () => {
  for (const ind of INDUSTRIES) {
    let st = firstTwo(startGame(s, cfg({industry: ind.key})));
    assert.equal(st.decisions, SITUATION_AFTER_DECISION);
    assert.equal(st.interrupt, true);
    const sit = situationOf(st);
    assert.ok(ind.situations.some(x => x.id === sit.id), ind.key);
    const ids = availableOptions(s, st).map(o => o.id);
    assert.deepEqual(ids, sit.options.map(o => o.id));
    const node = st.node;
    st = choose(s, st, ids[0], {events: false});
    assert.equal(st.interrupt, false);
    assert.equal(st.node, node);
    assert.equal(st.history.at(-1).kind, 'situation');
    assert.ok(availableOptions(s, st).every(o => !o.id.startsWith(ind.key + '_')));
  }
});

test('distintas semillas sortean distintas situaciones de la misma industria', () => {
  const seen = new Set(Array.from({length: 30}, (_, seed) => startGame(s, cfg({seed})).situation));
  assert.equal(seen.size, INDUSTRIES.find(i => i.key === 'salud').situations.length);
});

test('al vencer el tiempo en la situación se aplica su «no decidir», y la reconstrucción coincide', () => {
  let st = firstTwo(startGame(s, cfg()));
  assert.ok(timeLimitFor(s, st) > 0);
  st = timeout(s, st, {events: false});
  const step = st.history.at(-1);
  assert.equal(step.kind, 'situation'); assert.equal(step.timedOut, true);
  assert.ok(situationOf(st).options.find(o => o.id === step.option).inaction);
  assert.deepEqual(replayGame(s, st.config, actionsOf(st)).indicators, st.indicators);
});

test('la situación cuenta en el debrief y no rompe la exploración de cierres', () => {
  let st = firstTwo(startGame(s, cfg()));
  assert.ok((reachableCloses(s, st) ?? new Set()).size >= 1);
  st = choose(s, st, availableOptions(s, st)[0].id, {events: false});
  while (!st.finished) st = choose(s, st, availableOptions(s, st)[0].id, {events: false});
  const d = debrief(s, st);
  assert.ok(d.competencies.length > 0);
  assert.equal(d.series.confianza.length, st.history.length + 1);
});

test('todos los escenarios listados funcionan con cada industria de principio a fin', () => {
  for (const sc of LISTED_SCENARIOS) for (const ind of INDUSTRIES) {
    let st = startGame(sc, cfg({industry: ind.key, seed: 3}));
    let saw = false;
    while (!st.finished) { saw ||= st.interrupt; st = choose(sc, st, availableOptions(sc, st).at(-1).id); }
    assert.ok(saw || st.decisions < SITUATION_AFTER_DECISION + 1, `${sc.id}/${ind.key}`);
  }
});

test('guardado: la simulación nueva activa situaciones y el reloj se reinicia al aparecer la situación', async () => {
  let clock = 1000;
  const svc = createAttemptService(memoryAttemptRepository(), {now: () => clock, seed: () => 77, newId: () => 'attempt-situacion'});
  const v = await svc.start('u1', {scenario: s.id, archetype: 'analitico', industry: 'retail', difficulty: 'senior', timers: true, fromAttempt: null});
  assert.equal(v.config.situations, true);
  let cur = await svc.act('u1', {id: v.id, revision: 1, action: {type: 'choose', option: 'escuchar'}});
  clock += 1000;
  cur = await svc.act('u1', {id: v.id, revision: cur.revision, action: {type: 'choose', option: 'taller'}});
  const st = replayGame(s, cur.config, cur.actions);
  assert.equal(st.interrupt, true);
  assert.equal(cur.secondsLeft, timeLimitFor(s, st));
  clock += timeLimitFor(s, st) * 1000 + TIMER_GRACE_MS + 1;
  const late = await svc.act('u1', {id: v.id, revision: cur.revision, action: {type: 'choose', option: availableOptions(s, st)[0].id}});
  assert.deepEqual(late.applied, {type: 'timeout'});
});
