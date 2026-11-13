import test from 'node:test';
import assert from 'node:assert/strict';
import {settingsFixture, attendanceFixture, personFixture} from '../tests/helpers/server-page-fixtures.mjs';

// Opt-in local comparison; permanent unit tests need no Git history or subprocess.
if (!process.env.GARCILOGA_PAGE_BASELINE_ROOT) throw Error('GARCILOGA_PAGE_BASELINE_ROOT is required');
test('configuration HTML matches the baseline for supervisor and administrator', async t => {
  for (const isAdmin of [false, true]) {
    const before = settingsFixture(t, {baseline: true, isAdmin}), after = settingsFixture(t, {isAdmin});
    assert.equal(await after.render(), await before.render());
    t.diagnostic(JSON.stringify({view: isAdmin ? 'admin' : 'supervisor', beforeQueries: before.calls.length, afterQueries: after.calls.length}));
  }
});
test('attendance HTML matches the complete baseline; filtered signatures survive truncated history', async t => {
  const before = attendanceFixture(t, {baseline: true}), after = attendanceFixture(t);
  assert.equal(await after.render(), await before.render());
  const limitedBefore = attendanceFixture(t, {baseline: true, cap: 1000}), limitedAfter = attendanceFixture(t, {cap: 1000});
  await limitedBefore.render(); await limitedAfter.render();
  assert.deepEqual(limitedBefore.signed.map(p => p.status), ['PENDING', 'PENDING']);
  assert.deepEqual(limitedAfter.signed.map(p => p.status), ['EMPLOYEE_SIGNED', 'SUPERVISOR_APPROVED']);
  t.diagnostic('Fixture: 1,202 historical signatures→2 relevant rows; network/database latency not measured.');
});
test('employee profile HTML and review props match the baseline', async t => {
  const before = personFixture(t, {baseline: true}), after = personFixture(t);
  assert.equal(await after.render(), await before.render());
  assert.deepEqual(after.childProps, before.childProps);
  assert.equal(after.calls.length, before.calls.length);
});
test('employee profile needs fewer outer dependency waves after authorization', async t => {
  async function measure(baseline) {
    let complete = false; const pending = [], waves = [];
    const x = personFixture(t, {baseline, wait: query => new Promise(resolve => pending.push({table: query.table, resolve}))});
    const rendering = x.render().then(html => {complete = true; return html;});
    for (let step = 0; step < 30 && !complete; step++) {
      await new Promise(resolve => setImmediate(resolve));
      if (pending.length) {
        const wave = pending.splice(0); waves.push(wave.map(q => q.table));
        for (const query of wave) query.resolve();
      }
    }
    assert.equal(complete, true, 'all bounded fixture reads must finish');
    await rendering; return waves.length;
  }
  const before = await measure(true), after = await measure(false);
  assert.equal(before, 8); assert.equal(after, 2);
  t.diagnostic(JSON.stringify({scope: 'outer server-page scheduling with mocked loaders; not internal SQL waves or latency', beforeWaves: before, afterWaves: after}));
});
