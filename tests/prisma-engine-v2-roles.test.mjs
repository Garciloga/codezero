import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {LISTED_SCENARIOS, scenarioById, scenarioErrors, optionCosts, optionBalance, startGame, choose, availableOptions,
  reachableCloses, debrief} from '../lib/prisma-engine-v2/index.ts';

const cfg = (over = {}) => ({seed: 3, archetype: 'analitico', industry: 'saas', difficulty: 'senior', ...over});

test('cada puesto publicado en el catálogo tiene al menos un escenario, con el mismo nombre', () => {
  const published = JSON.parse(readFileSync(new URL('../lib/position-curricula/published.json', import.meta.url), 'utf8'));
  const titles = (Array.isArray(published) ? published : published.positions ?? Object.values(published)).map(p => p.title);
  assert.ok(titles.length >= 9);
  const positions = new Set(LISTED_SCENARIOS.map(s => s.position));
  for (const p of titles) assert.ok(positions.has(p), `sin escenario: ${p}`);
  for (const p of positions) assert.ok(titles.includes(p), `puesto fuera del catálogo: ${p}`);
  assert.ok(!LISTED_SCENARIOS.some(s => s.id.startsWith('public-')));
});

test('cada escenario listado es válido, bilingüe, con costos, dilemas sin opción buena y presión', () => {
  for (const s of LISTED_SCENARIOS) {
    assert.deepEqual(scenarioErrors(s), [], s.id);
    for (const n of s.nodes) for (const o of n.options) assert.ok(optionCosts(o).length >= 1, `${s.id}/${o.id}`);
    const dilemmas = s.nodes.filter(n => n.kind === 'dilemma');
    assert.ok(dilemmas.length >= 1, `${s.id} sin dilema`);
    for (const n of dilemmas) for (const o of n.options) assert.ok(optionBalance(o) < 0, `${s.id}/${o.id}`);
    assert.ok(s.nodes.some(n => n.timeLimit), `${s.id} sin nodo con tiempo`);
    assert.ok((s.events ?? []).length >= 2, `${s.id} sin eventos`);
    assert.ok(s.nodes.some(n => n.options.some(o => o.deferred?.length)), `${s.id} sin efectos diferidos`);
  }
});

test('todos los cierres de cada escenario listado son alcanzables', () => {
  for (const s of LISTED_SCENARIOS) {
    const reached = new Set();
    for (const over of [{}, {archetype: 'hostil', difficulty: 'manager'}, {archetype: 'politico', difficulty: 'junior'}, {archetype: 'apurado'}])
      for (let seed = 0; seed < 12; seed++) for (const c of reachableCloses(s, startGame(s, cfg({...over, seed})), 200000) ?? []) reached.add(c);
    assert.deepEqual([...reached].sort(), s.closes.map(c => c.id).sort(), s.id);
  }
});

test('Account Manager: maquillar el piloto se cobra si el interlocutor es técnico', () => {
  const s = scenarioById('am-expansion-bajo-presion');
  let seed = 0;
  while (startGame(s, cfg({seed})).world.interlocutor !== 'tecnico') seed++;
  let st = startGame(s, cfg({seed}));
  for (const o of ['descubrir_necesidad', 'piloto_gratis', 'maquillar', 'contrato_multianual']) st = choose(s, st, o, {events: false});
  assert.ok(st.finished);
  const fired = st.history.flatMap(h => h.triggered).find(t => t.option === 'maquillar');
  assert.ok(fired && !fired.defused && fired.applied.confianza < 0);
});

test('Soporte: reproducir el error desactiva la consecuencia del atajo y el debrief señala competencias', () => {
  const s = scenarioById('sop-cola-critica');
  let st = startGame(s, cfg());
  for (const o of ['triage', 'reproducir', 'decir_verdad', 'llamada_ahora', 'base_conocimiento']) st = choose(s, st, o, {events: false});
  assert.ok(st.finished && st.close);
  const d = debrief(s, st);
  assert.ok(d.competencies.some(c => c.key === 'documentation'));
  assert.equal(availableOptions(s, st).length, 0);
});
