import test from 'node:test';
import assert from 'node:assert/strict';
import {attendanceTeamFixture, org} from './helpers/attendance-team-fixture.mjs';

test('directory and open sessions include rows past the API cap with scoped session queries', async () => {
  const x = attendanceTeamFixture({employeeCount: 1501, openSessionCount: 1101}), html = await x.render();
  assert.ok(html.includes('En turno ahora (1101)')); assert.ok(html.includes('Persona 1100 (1101)'));
  const reads = x.calls.filter(q => q.scope === 'session' && ['tt_employees', 'tt_work_sessions'].includes(q.table));
  assert.equal(reads.length, 7);
  for (const q of reads) {
    assert.ok(q.filters.some(f => f[0] === 'eq' && f[1] === 'organization_id' && f[2] === org));
    assert.ok(q.filters.some(f => f[0] === 'limit' && f[1] === 500));
    assert.ok(q.filters.some(f => f[0] === 'order' && f[1] === 'id'));
    if (q.table === 'tt_employees') assert.ok(q.filters.some(f => f[0] === 'eq' && f[1] === 'active' && f[2] === true));
    else assert.deepEqual(q.filters.find(f => f[0] === 'in'), ['in', 'state', ['WORKING', 'ON_BREAK', 'ON_MEAL']]);
  }
});

test('short pages keep complete names/session totals and read-only supervisors gain no write controls', async () => {
  const x = attendanceTeamFixture({employeeCount: 251, openSessionCount: 201, apiCap: 100, isAdmin: false, canEdit: false});
  const html = await x.render();
  assert.ok(html.includes('En turno ahora (201)')); assert.ok(html.includes('Persona 200 (201)'));
  assert.ok(!x.events.some(e => ['sign', 'PeriodLock', 'PeriodForm'].includes(e.label)));
});

test('an incomplete session list is reported as unavailable rather than no one working', async () => {
  for (const options of [{directoryPageError: 'tt_work_sessions'}, {emptyDirectoryPage: true}, {missingDirectoryCount: true}]) {
    const x = attendanceTeamFixture({employeeCount: 1501, openSessionCount: 1101, ...options}), html = await x.render();
    assert.ok(html.includes('No fue posible consultar todas las sesiones abiertas'));
    assert.ok(!html.includes('Nadie está en turno en este momento'));
    assert.ok(html.includes('En turno ahora (—)'));
  }
});

test('incomplete directory warns about names and prevents period approval/closure with unverified names', async () => {
  const x = attendanceTeamFixture({employeeCount: 1501, directoryPageError: 'tt_employees'}), html = await x.render();
  assert.ok(html.includes('No fue posible consultar el directorio completo'));
  assert.ok(html.includes('No fue posible consultar el periodo completo'));
  assert.ok(!x.events.some(e => ['sign', 'PeriodLock'].includes(e.label)));
  assert.ok(html.includes('Turnos por cubrir'));
});

test('directory and session ceilings return explicit errors, while a genuinely empty session list keeps its empty state', async () => {
  for (const options of [{employeeCount: 2000}, {openSessionCount: 2000}]) {
    const x = attendanceTeamFixture(options), html = await x.render();
    assert.ok(html.includes(options.employeeCount ? 'No fue posible consultar el directorio completo' : 'No fue posible consultar todas las sesiones abiertas'));
  }
  const empty = attendanceTeamFixture({openSessionCount: 0});
  assert.ok((await empty.render()).includes('Nadie está en turno en este momento'));
});
