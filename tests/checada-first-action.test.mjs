import test from 'node:test';
import assert from 'node:assert/strict';
import {checadaFixture, clockKey, clockOrg, clockUser, clockText, tick} from './helpers/checada-fixture.mjs';
const queued = id => ({clientPunchId: id, type: 'CLOCK_IN', recordedAtUtc: '2026-11-12T12:00:00Z'});

test('first activation responds immediately and a repeated pre-commit tap cannot duplicate GPS or POST; Presence Shield survives', async t => {
  const x = await checadaFixture(t), button = x.button('Registrar entrada');
  const first = button.props.onClick(); await button.props.onClick();
  assert.equal(x.geoReads(), 1); assert.equal(x.posts.length, 0);
  assert.ok(clockText(x.render()).includes('Registrando marca…'));
  x.releaseGeo(); await tick(); assert.equal(x.posts.length, 1);
  assert.equal(x.posts[0].expectedUserId, clockUser); assert.equal(x.posts[0].offlineQueueVersion, 2);
  assert.equal(x.posts[0].punches[0].presenceToken, 'fixture-qr');
  assert.deepEqual(x.posts[0].punches[0].geo, {lat: 19, lng: -99, accuracyMeters: 4});
  x.respond(0); await first;
  assert.ok(clockText(x.render()).includes('Presencia validada con GPS + QR'));
});

test('queue replay uses batches of 50, excludes other identities and keeps missing acknowledgements plus provisional feedback', async t => {
  const foreignKey = `tt-queue:v2:${clockOrg}:other-user`, legacyKey = `tt-queue:${clockOrg}`;
  const foreign = JSON.stringify([queued('foreign')]), legacy = JSON.stringify([queued('legacy')]);
  const x = await checadaFixture(t, {initial: Array.from({length: 51}, (_, n) => queued(`queued-${n}`)), entries: {[foreignKey]: foreign, [legacyKey]: legacy}});
  assert.equal(x.posts.length, 1); assert.equal(x.posts[0].punches.length, 50);
  await x.button('Registrar entrada').props.onClick(); assert.equal(x.geoReads(), 0);
  x.respond(0, {presence: 'PROVISIONAL'}); await tick(); await tick();
  assert.equal(x.posts.length, 2); assert.equal(x.posts[1].punches.length, 1);
  x.respond(1, {results: []}); await tick(); await tick();
  assert.equal(JSON.parse(x.storage.get(clockKey)).length, 1);
  assert.equal(x.storage.get(foreignKey), foreign); assert.equal(x.storage.get(legacyKey), legacy);
  assert.ok(clockText(x.render()).includes('Falta confirmar parte del envío'));
  assert.ok(clockText(x.render()).includes('Hay marcas antiguas sin autor verificable'));
  x.online(); await tick(); x.respond(2, {presence: 'PROVISIONAL'}); await tick(); await tick();
  assert.deepEqual(JSON.parse(x.storage.get(clockKey)), []);
  assert.ok(clockText(x.render()).includes('provisional(es) sincronizadas'));
});

test('a pending capture excludes online-event replay until capture finishes', async t => {
  const x = await checadaFixture(t), first = x.button('Registrar entrada').props.onClick();
  x.storage.set(clockKey, JSON.stringify([queued('pending')]));
  x.online(); await tick(); assert.equal(x.posts.length, 0);
  x.releaseGeo(); await tick(); x.respond(0); await first;
  x.online(); await tick(); assert.equal(x.posts.length, 2);
  assert.equal(x.posts[0].isOfflineSync, false); assert.equal(x.posts[1].isOfflineSync, true);
  x.respond(1); await tick(); await tick();
});

test('unavailable storage retains a retryable mark with its original identity, GPS and QR', async t => {
  const x = await checadaFixture(t, {online: false, blocked: true, compact: false});
  const first = x.button('Registrar entrada').props.onClick(); x.releaseGeo(); await first;
  const ids = x.uuidCalls(); assert.ok(clockText(x.render()).includes('todavía no está confirmada'));
  x.blockStorage(false); x.nav.onLine = true;
  const retry = x.button('Reintentar marca pendiente').props.onClick(); await tick();
  assert.equal(x.geoReads(), 1); assert.equal(x.uuidCalls(), ids);
  assert.equal(x.posts[0].punches[0].presenceToken, 'fixture-qr');
  x.respond(0, {presence: 'PROVISIONAL'}); await retry; await tick(); await tick();
  assert.ok(clockText(x.render()).includes('Entrada provisional registrada'));
});

test('actor mismatch leaves the queue untouched and blocks further capture', async t => {
  const x = await checadaFixture(t, {initial: [queued('pending')]});
  x.respond(0, {status: 409, error: 'ATTENDANCE_ACTOR_MISMATCH'}); await tick(); await tick();
  assert.deepEqual(JSON.parse(x.storage.get(clockKey)), [queued('pending')]);
  assert.equal(x.button('Registrar entrada').props.disabled, true);
});

test('a successful HTTP response without a matching verdict queues the original mark for an idempotent retry', async t => {
  const x = await checadaFixture(t), first = x.button('Registrar entrada').props.onClick();
  x.releaseGeo(); await tick(); x.respond(0, {results: []}); await first;
  const original = x.posts[0].punches[0];
  assert.deepEqual(JSON.parse(x.storage.get(clockKey)), [original]);
  x.online(); await tick(); assert.deepEqual(x.posts[1].punches, [original]);
  assert.equal(x.geoReads(), 1); x.respond(1); await tick(); await tick();
  assert.deepEqual(JSON.parse(x.storage.get(clockKey)), []);
});
