import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SCENARIOS_V2, scenarioById, scenarioErrors, optionCosts, optionBalance, startGame, choose, timeout, investigate,
  availableOptions, replayGame, exportCarry, decisionMap, debrief, reachableCloses, timeLimitFor, nodeBody,
  effectiveDelta, nodeOf, DIFFICULTIES, INDICATORS,
} from '../lib/prisma-engine-v2/index.ts';
import {LEGACY_PUBLIC_V2} from '../lib/prisma-engine-v2/scenarios/legacy-public-expanded.ts';
import {PUBLIC_EXPANDED_SCENARIO} from '../lib/prisma-public-expanded.ts';

const CS = SCENARIOS_V2.filter(s => s.id.startsWith('cs-'));
const renov = scenarioById('cs-renovacion-en-riesgo');
const onb = scenarioById('cs-onboarding-descarrilado');
const inc = scenarioById('cs-incidente-critico');
const cfg = (over = {}) => ({seed: 7, archetype: 'analitico', industry: 'saas', difficulty: 'senior', ...over});
const deepFreeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };
/** Busca una semilla cuyo mundo cumpla el predicado (determinista). */
const seedWhere = (s, pred, over = {}) => { for (let i = 0; i < 500; i++) { const st = startGame(s, cfg({...over, seed: i})); if (pred(st.world)) return i; } throw new Error('no seed'); };

test('los escenarios de Customer Success son válidos y bilingües; la migración es válida', () => {
  assert.equal(CS.length, 3);
  for (const s of CS) assert.deepEqual(scenarioErrors(s), [], s.id);
  assert.deepEqual(scenarioErrors(LEGACY_PUBLIC_V2, {requireEnglish: false}), []);
});

test('ninguna opción mejora todos los indicadores: cada una tiene al menos un costo', () => {
  for (const s of SCENARIOS_V2) for (const n of s.nodes) for (const o of n.options)
    assert.ok(optionCosts(o).length >= 1, `${s.id}/${n.id}/${o.id} no tiene costo`);
});

test('dilemas sin opción buena: en cada dilema todas las opciones tienen balance negativo', () => {
  let dilemmas = 0;
  for (const s of CS) for (const n of s.nodes.filter(x => x.kind === 'dilemma')) {
    dilemmas++;
    for (const o of n.options) assert.ok(optionBalance(o) < 0, `${s.id}/${o.id}`);
  }
  assert.ok(dilemmas >= 3);
});

test('el validador detecta opciones sin costo, ciclos y cierres fuera de rango', () => {
  const bad = structuredClone(renov);
  bad.nodes[0].options[0].effects = {confianza: 5};
  bad.nodes[0].options[0].variants = [];
  bad.nodes.find(n => n.id === 'propuesta').options[0].next = 'llamada';
  bad.closes = bad.closes.slice(0, 5);
  const errs = scenarioErrors(bad).join('\n');
  assert.match(errs, /no tiene ningún costo/);
  assert.match(errs, /ciclo/);
  assert.match(errs, /6–8 cierres/);
});

test('motor puro y determinista: misma semilla + mismas acciones = misma simulación; no muta el estado', () => {
  const actions = [{type: 'investigate', variable: 'competidor'}, {type: 'choose', option: 'escuchar'}, {type: 'choose', option: 'taller'},
    {type: 'choose', option: 'plan_conjunto'}];
  const a = replayGame(renov, cfg({seed: 42}), actions);
  const b = replayGame(renov, cfg({seed: 42}), actions);
  assert.deepEqual(a, b);
  const frozen = deepFreeze(startGame(renov, cfg()));
  const before = JSON.stringify(frozen);
  choose(renov, frozen, 'escuchar');
  assert.equal(JSON.stringify(frozen), before);
});

test('cada estado tiene los 7 indicadores, acotados entre 0 y 100', () => {
  assert.deepEqual([...INDICATORS], ['confianza', 'capacidad', 'riesgo', 'tiempo', 'relacionInterna', 'margen', 'reputacion']);
  let st = startGame(inc, cfg({difficulty: 'manager', archetype: 'hostil'}));
  while (!st.finished) { st = choose(inc, st, availableOptions(inc, st).at(-1).id); }
  for (const k of INDICATORS) assert.ok(st.indicators[k] >= 0 && st.indicators[k] <= 100, k);
});

test('variables ocultas: se sortean con la semilla y la misma opción cambia de efecto según el mundo', () => {
  const worlds = new Set(Array.from({length: 40}, (_, i) => JSON.stringify(startGame(renov, cfg({seed: i})).world)));
  assert.ok(worlds.size > 4);
  const pol = seedWhere(renov, w => w.interlocutor === 'politico');
  const tec = seedWhere(renov, w => w.interlocutor === 'tecnico');
  const at = seed => { let st = startGame(renov, cfg({seed})); st = choose(renov, st, 'escuchar', {events: false}); st = choose(renov, st, 'mapa_poder', {events: false}); return st; };
  const opt = nodeOf(renov, 'comite').options.find(o => o.id === 'datos');
  assert.notDeepEqual(effectiveDelta(at(pol), opt), effectiveDelta(at(tec), opt));
  assert.ok(effectiveDelta(at(pol), opt).confianza < effectiveDelta(at(tec), opt).confianza);
});

test('Investigar revela una variable a cambio de tiempo y no se repite', () => {
  const st = startGame(renov, cfg());
  const after = investigate(renov, st, 'presupuesto');
  assert.deepEqual(after.revealed, ['presupuesto']);
  assert.ok(after.indicators.tiempo < st.indicators.tiempo);
  assert.equal(after.node, st.node);
  assert.throws(() => investigate(renov, after, 'presupuesto'), /INVALID_INVESTIGATION/);
});

test('presión: al vencer el tiempo se aplica «no decidir», que también cuesta', () => {
  const st = startGame(renov, cfg());
  assert.equal(timeLimitFor(renov, st), 72); // 60 s × Senior 1 × analítico 1.2
  assert.ok(timeLimitFor(renov, startGame(renov, cfg({difficulty: 'manager', archetype: 'apurado'}))) < timeLimitFor(renov, startGame(renov, cfg({difficulty: 'junior'}))));
  const t = timeout(renov, st, {events: false});
  assert.equal(t.history[0].kind, 'timeout');
  assert.equal(t.history[0].option, 'llamada_no_decidir');
  assert.ok(t.indicators.confianza < st.indicators.confianza);
  assert.throws(() => timeout(renov, t), /NODE_NOT_TIMED/);
});

test('efectos diferidos: se disparan N decisiones después, al llegar a un nodo, o se desactivan', () => {
  // prometer → efecto a 2 decisiones; si se renegocia la fecha, se desactiva.
  let a = startGame(renov, cfg());
  a = choose(renov, a, 'prometer', {events: false});
  a = choose(renov, a, 'parche', {events: false});
  assert.equal(a.history.at(-1).triggered.length, 0, 'todavía no');
  a = choose(renov, a, 'plan_conjunto', {events: false});
  assert.equal(a.history.at(-1).triggered.length, 1);
  assert.equal(a.history.at(-1).triggered[0].defused, false);
  assert.ok(a.history.at(-1).triggered[0].applied.confianza < 0);
  let b = startGame(renov, cfg());
  b = choose(renov, b, 'prometer', {events: false});
  b = choose(renov, b, 'renegociar', {events: false});
  b = choose(renov, b, 'plan_conjunto', {events: false});
  assert.equal(b.history.at(-1).triggered[0].defused, true);
  // atNode: esperar el diagnóstico se cobra cuando el cliente llama.
  let c = startGame(inc, cfg());
  c = choose(inc, c, 'esperar_diagnostico', {events: false});
  c = choose(inc, c, 'dejar_ingenieria', {events: false});
  assert.equal(c.node, 'cliente_llama');
  assert.equal(c.history.at(-1).triggered[0].fromNode, 'alerta');
});

test('condiciones de disponibilidad: por indicador y por bandera de una decisión previa', () => {
  let st = startGame(renov, cfg());
  st = choose(renov, st, 'escalar', {events: false}); // relacionInterna 55 → 49
  assert.ok(availableOptions(renov, st).some(o => o.id === 'mapa_poder'));
  let low = startGame(renov, cfg({difficulty: 'manager'}));
  low = choose(renov, low, 'escalar', {events: false}); // efecto más fuerte en Manager → 47
  low = {...low, indicators: {...low.indicators, relacionInterna: 40}};
  assert.ok(!availableOptions(renov, low).some(o => o.id === 'mapa_poder'));
  const comite = choose(renov, st, 'mapa_poder', {events: false});
  assert.ok(availableOptions(renov, comite).some(o => o.id === 'alianza'));
  assert.ok(comite.flags.includes('mapa_poder'));
});

test('grafo, no árbol: caminos distintos llegan al mismo nodo con indicadores diferentes', () => {
  const p1 = [ 'escuchar', 'taller'].reduce((st, o) => choose(renov, st, o, {events: false}), startGame(renov, cfg()));
  const p2 = ['prometer', 'presionar'].reduce((st, o) => choose(renov, st, o, {events: false}), startGame(renov, cfg()));
  assert.equal(p1.node, 'propuesta'); assert.equal(p2.node, 'propuesta');
  assert.notDeepEqual(p1.indicators, p2.indicators);
});

test('eventos a mitad de la simulación: aparecen según probabilidad y estado, de forma reproducible', () => {
  let fired = null;
  for (let seed = 0; seed < 200 && !fired; seed++) {
    const st = choose(renov, startGame(renov, cfg({seed})), 'escuchar');
    if (st.history.some(h => h.kind === 'event')) fired = {seed, st};
  }
  assert.ok(fired, 'algún evento debe aparecer');
  assert.deepEqual(choose(renov, startGame(renov, cfg({seed: fired.seed})), 'escuchar'), fired.st);
  const ev = fired.st.history.find(h => h.kind === 'event');
  assert.ok(renov.events.some(e => e.id === ev.event));
});

test('variantes: dificultad escala efectos e indicadores visibles; arquetipo cambia texto y pesos', () => {
  const d = k => effectiveDelta(startGame(renov, cfg({difficulty: k})), nodeOf(renov, 'llamada').options.find(o => o.id === 'prometer'));
  assert.ok(Math.abs(d('manager').riesgo) > Math.abs(d('junior').riesgo));
  assert.equal(DIFFICULTIES.junior.visible.length, 7);
  assert.ok(DIFFICULTIES.manager.visible.length < DIFFICULTIES.senior.visible.length);
  const n = nodeOf(renov, 'llamada');
  assert.notEqual(nodeBody(n, startGame(renov, cfg({archetype: 'hostil'})), 'es'), nodeBody(n, startGame(renov, cfg()), 'es'));
  assert.match(nodeBody(nodeOf(onb, 'kickoff'), startGame(onb, cfg()), 'en'), /sponsor/);
});

test('6 a 8 cierres por escenario, con epílogo a 3 meses y a 1 año, todos alcanzables', () => {
  for (const s of CS) {
    assert.ok(s.closes.length >= 6 && s.closes.length <= 8, s.id);
    for (const c of s.closes) { assert.ok(c.epilogue3m.es && c.epilogue1y.es && c.epilogue1y.en); }
    const reached = new Set();
    for (const over of [{}, {archetype: 'hostil', difficulty: 'manager'}, {archetype: 'politico', difficulty: 'junior'}, {archetype: 'apurado'}])
      for (let seed = 0; seed < 12; seed++) for (const c of reachableCloses(s, startGame(s, cfg({...over, seed})), 200000) ?? []) reached.add(c);
    assert.deepEqual([...reached].sort(), s.closes.map(c => c.id).sort(), s.id);
  }
});

test('escenarios encadenables: el estado final de uno inicia el siguiente', () => {
  let st = startGame(onb, cfg());
  for (const o of ['alcance_minimo', 'documentar_bloqueo', 'pausar', 'salida_parcial', 'guardia']) st = choose(onb, st, o, {events: false});
  assert.ok(st.finished && st.close);
  const carry = exportCarry(onb, st);
  assert.ok(onb.chainsTo.includes(renov.id));
  assert.ok(carry.flags.includes('champion_perdido') && carry.flags.includes(`cierre:${onb.id}:${st.close}`));
  const next = startGame(renov, cfg(), carry);
  assert.ok(next.flags.includes('bloqueo_documentado'));
  assert.notDeepEqual(next.indicators, renov.initial);
});

test('mapa único: ruta tomada, rutas no tomadas y efectos diferidos desde su causa', () => {
  let st = startGame(renov, cfg());
  for (const o of ['prometer', 'parche', 'plan_conjunto']) st = choose(renov, st, o, {events: false});
  const map = decisionMap(renov, st);
  assert.ok(map.edges.some(e => e.from === 'llamada' && e.option === 'prometer' && e.status === 'taken'));
  assert.ok(map.edges.some(e => e.from === 'llamada' && e.option === 'escuchar' && e.status === 'notTaken'));
  assert.ok(map.edges.some(e => e.status === 'unreached'));
  assert.ok(map.deferred.some(d => d.from === 'llamada' && d.to === 'negociacion' && d.fired));
  assert.equal(map.nodes.find(n => n.id === 'negociacion').status, 'current');
  assert.equal(map.nodes.find(n => n.id === 'propuesta').status, 'visited');
});

test('debrief: punto de no retorno, evolución de indicadores y competencias practicadas', () => {
  let st = startGame(inc, cfg());
  for (const o of ['avisar_ya', 'cada_hora', 'transparencia', 'soporte_premium', 'postmortem_conjunto']) st = choose(inc, st, o, {events: false});
  const d = debrief(inc, st);
  assert.equal(d.close, st.close);
  assert.ok(d.noReturn && inc.nodes.some(n => n.id === d.noReturn.node));
  for (const k of INDICATORS) assert.equal(d.series[k].length, st.history.length + 1);
  assert.ok(d.competencies.length >= 3 && d.competencies[0].label);
  assert.equal(d.evidenceClass, 'simulation');
});

test('migración: el escenario público v1 conserva nodos, opciones y efectos diferidos', () => {
  assert.equal(LEGACY_PUBLIC_V2.nodes.length, PUBLIC_EXPANDED_SCENARIO.nodes.length);
  const legacyChoices = PUBLIC_EXPANDED_SCENARIO.nodes.reduce((a, n) => a + n.choices.length, 0);
  assert.equal(LEGACY_PUBLIC_V2.nodes.reduce((a, n) => a + n.options.length, 0), legacyChoices);
  const promise = nodeOf(LEGACY_PUBLIC_V2, 'start').options.find(o => o.id === 'start-promise');
  assert.deepEqual(promise.deferred.map(d => d.atNode), ['delayed', 'team_impact']);
  assert.equal(promise.effects.confianza, 8);
});
