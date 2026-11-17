import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createAttemptService, memoryAttemptRepository, decodeWrite, TIMER_GRACE_MS} from '../lib/prisma-engine-v2/attempts.ts';
import {replayGame, scenarioById, timeLimitFor, availableOptions} from '../lib/prisma-engine-v2/index.ts';

/** Responde la situación de industria si quedó activa (aparece en toda simulación nueva). */
async function answerSituation(svc, owner, cur) {
  const sc = scenarioById(cur.scenario), st = replayGame(sc, cur.config, cur.actions, cur.carry ?? undefined);
  return st.interrupt ? svc.act(owner, {id: cur.id, revision: cur.revision, action: {type: 'choose', option: availableOptions(sc, st)[0].id}}) : cur;
}

const setup = () => {
  let clock = 1_000_000, n = 0;
  const repo = memoryAttemptRepository();
  const svc = createAttemptService(repo, {now: () => clock, seed: () => 4242 + n, newId: () => `attempt-${++n}`.padEnd(10, '0')});
  return {svc, repo, tick: ms => { clock += ms; }};
};
const start = (scenario = 'cs-renovacion-en-riesgo', timers = false, fromAttempt = null) =>
  ({scenario, archetype: 'analitico', industry: 'saas', difficulty: 'senior', timers, fromAttempt});

test('el servidor sortea la semilla: la petición no puede elegirla', async () => {
  assert.equal(decodeWrite({kind: 'start', ...start(), seed: 1}), null);
  const {svc} = setup();
  const v = await svc.start('u1', start());
  assert.equal(v.config.seed, 4242);
});

test('se guarda dónde se quedó: al volver, la simulación abierta se reconstruye igual', async () => {
  const {svc} = setup();
  const v = await svc.start('u1', start());
  const a = await svc.act('u1', {id: v.id, revision: 1, action: {type: 'choose', option: 'escuchar'}});
  const {open} = await svc.list('u1');
  assert.equal(open.length, 1);
  assert.deepEqual(open[0].actions, a.actions);
  const s = scenarioById(open[0].scenario);
  assert.equal(replayGame(s, open[0].config, open[0].actions).node, 'diagnostico');
});

test('no se puede corregir: una decisión tomada no se reescribe ni se repite', async () => {
  const {svc} = setup();
  const v = await svc.start('u1', start());
  await svc.act('u1', {id: v.id, revision: 1, action: {type: 'choose', option: 'prometer'}});
  // Reenviar con la revisión anterior (intento de «deshacer» y elegir otra cosa) se rechaza.
  await assert.rejects(svc.act('u1', {id: v.id, revision: 1, action: {type: 'choose', option: 'escuchar'}}), /REVISION_CONFLICT/);
  const {open} = await svc.list('u1');
  assert.deepEqual(open[0].actions, [{type: 'choose', option: 'prometer'}]);
});

test('una sola simulación abierta por escenario; terminada no admite cambios; repetir crea una nueva', async () => {
  const {svc} = setup();
  const v = await svc.start('u1', start('cs-incidente-critico'));
  await assert.rejects(svc.start('u1', start('cs-incidente-critico')), /OPEN_ATTEMPT_EXISTS/);
  let cur = v;
  for (const o of ['avisar_ya', 'cada_hora', 'transparencia', 'credito_parcial', 'postmortem_conjunto'])
  { cur = await svc.act('u1', {id: v.id, revision: cur.revision, action: {type: 'choose', option: o}}); cur = await answerSituation(svc, 'u1', cur); }
  assert.ok(cur.finished && cur.close);
  await assert.rejects(svc.act('u1', {id: v.id, revision: cur.revision, action: {type: 'choose', option: 'x'}}), /ATTEMPT_FINISHED/);
  const again = await svc.start('u1', start('cs-incidente-critico'));
  assert.notEqual(again.id, v.id);
  assert.equal((await svc.list('u1')).finished[0].id, v.id);
});

test('el reloj lo lleva el servidor: una decisión tardía se convierte en «no decidir»', async () => {
  const {svc, tick} = setup();
  const v = await svc.start('u1', start('cs-renovacion-en-riesgo', true));
  const limit = timeLimitFor(scenarioById(v.scenario), replayGame(scenarioById(v.scenario), v.config, []));
  assert.equal(v.secondsLeft, limit);
  tick(limit * 1000 + TIMER_GRACE_MS + 1);
  const r = await svc.act('u1', {id: v.id, revision: 1, action: {type: 'choose', option: 'escuchar'}});
  assert.deepEqual(r.applied, {type: 'timeout'});
  assert.deepEqual(r.actions, [{type: 'timeout'}]);
});

test('otra persona no puede ver ni mover la simulación; opciones inválidas se rechazan', async () => {
  const {svc} = setup();
  const v = await svc.start('u1', start());
  await assert.rejects(svc.act('u2', {id: v.id, revision: 1, action: {type: 'choose', option: 'escuchar'}}), /ATTEMPT_NOT_FOUND/);
  await assert.rejects(svc.act('u1', {id: v.id, revision: 1, action: {type: 'choose', option: 'no-existe'}}), /INVALID_TRANSITION/);
  assert.equal((await svc.list('u2')).open.length, 0);
});

test('encadenar usa el estado final guardado de la simulación anterior', async () => {
  const {svc} = setup();
  const a = await svc.start('u1', start('cs-onboarding-descarrilado'));
  let cur = a;
  for (const o of ['alcance_minimo', 'documentar_bloqueo', 'pausar', 'salida_parcial', 'guardia'])
  { cur = await svc.act('u1', {id: a.id, revision: cur.revision, action: {type: 'choose', option: o}}); cur = await answerSituation(svc, 'u1', cur); }
  await assert.rejects(svc.start('u1', start('cs-incidente-critico', false, a.id)), /CARRY_NOT_AVAILABLE/);
  const b = await svc.start('u1', start('cs-renovacion-en-riesgo', false, a.id));
  assert.ok(b.carry && b.carry.flags.includes('bloqueo_documentado'));
});

test('la migración hace cumplir append-only, inmutabilidad, sin borrado y sin acceso directo', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261116200000_prisma_v2_attempts.sql', import.meta.url), 'utf8');
  for (const m of ['ATTEMPT_APPEND_ONLY', 'ATTEMPT_IMMUTABLE', 'ATTEMPT_NOT_DELETABLE', 'ATTEMPT_FINISHED', 'prisma_v2_attempts_one_open',
    'revoke all on codezero_private.prisma_v2_attempts from public, anon, authenticated']) assert.ok(sql.includes(m), m);
});
