import test from 'node:test';
import assert from 'node:assert/strict';
import {attendanceTeamFixture, org, actor} from './helpers/attendance-team-fixture.mjs';
const tick = () => new Promise(resolve => setImmediate(resolve));

test('team reads start independently of a pending overtime configuration after access checks', async t => {
  let release; const blocked = new Promise(resolve => {release = resolve;}); t.after(release);
  const x = attendanceTeamFixture({wait: q => q.table === 'tt_organization_settings' ? blocked : Promise.resolve()});
  const rendering = x.render();
  for (let n = 0; n < 4; n++) await tick();
  assert.ok(x.calls.some(q => q.table === 'tt_work_sessions'));
  release(); const html = await rendering;
  assert.ok(x.calls.some(q => q.table === 'tt_employee_period_signoffs'));
  assert.ok(html.includes('Asistencia del equipo')); assert.ok(html.includes('Persona (001)'));
  assert.equal(x.calls.length, 15);
  for (const q of x.calls.filter(q => !['tt_employee_period_signoffs', 'tt_calculated_timecards'].includes(q.table))) {
    if (q.table === 'tt_overtime_inbox') assert.deepEqual(q.args, {t: org, a: actor, max_rows: 150});
    else assert.ok(q.filters.some(f => f[0] === 'eq' && f[1] === 'organization_id' && f[2] === org));
  }
  for (const q of x.calls.filter(q => q.table === 'tt_calculated_timecards')) {
    assert.ok(q.filters.some(f => f[0] === 'eq' && (f[1] === 'organization_id' || f[1] === 'period_id')));
  }
});

test('denied context starts no admin client or data reads', async () => {
  const x = attendanceTeamFixture({authorized: false});
  await assert.rejects(x.render(), /NOT_FOUND/); assert.equal(x.calls.length, 0); assert.equal(x.events.length, 0);
});

test('three read rounds preserve supervisor read-only restrictions and skip missing period details', async () => {
  const x = attendanceTeamFixture({isAdmin: false, canEdit: false});
  const html = await x.render(); assert.equal(x.rounds(), 3); assert.equal(x.calls.length, 14);
  assert.ok(!x.calls.some(q => q.table === 'tt_hr_tickets'));
  assert.ok(!x.events.some(e => ['PeriodForm', 'PeriodLock', 'sign'].includes(e.label)));
  assert.ok(html.includes('Solo consulta'));
  const empty = attendanceTeamFixture({noPeriods: true});
  assert.ok((await empty.render()).includes('Aún no hay periodos'));
  assert.equal(empty.calls.length, 13); assert.ok(!empty.calls.some(q => q.table === 'tt_employee_period_signoffs'));
});

test('overtime configuration and inbox errors preserve fallback panels without blocking the rest of the board', async () => {
  for (const errorTable of ['tt_organization_settings', 'tt_overtime_inbox']) {
    const x = attendanceTeamFixture({errorTable}), html = await x.render();
    assert.ok(html.includes('Persona (001)'));
    assert.ok(html.includes(errorTable === 'tt_organization_settings' ? 'Métricas no disponibles' : 'No fue posible cargar las solicitudes pendientes'));
    assert.ok(x.calls.some(q => q.table === 'tt_employee_period_signoffs'));
  }
});
