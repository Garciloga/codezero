import test from 'node:test';
import assert from 'node:assert/strict';
import {attendanceTeamFixture, org} from './helpers/attendance-team-fixture.mjs';

test('period totals and signatures include pages beyond the API cap, using only the scoped session client', async () => {
  const x = attendanceTeamFixture({periodCardCount: 1501, periodSignoffCount: 1101, lastCardEmployee: true});
  const html = await x.render();
  assert.ok(html.includes('12000.0')); // 1,500 cards for the first employee; last card belongs to the second.
  assert.ok(x.events.some(e => e.label === 'sign' && e.props.employeeId === 'employee-01100' && e.props.status === 'SUPERVISOR_APPROVED'));
  const queries = x.calls.filter(q => q.scope === 'session' && ['tt_calculated_timecards', 'tt_employee_period_signoffs'].includes(q.table));
  assert.equal(queries.length, 7);
  for (const q of queries) {
    assert.ok(q.filters.some(f => f[0] === 'eq' && f[1] === 'organization_id' && f[2] === org));
    assert.ok(q.filters.some(f => f[0] === 'eq' && f[1] === 'period_id' && f[2] === 'period-a'));
    assert.ok(q.filters.some(f => f[0] === 'limit' && f[1] === 500));
  }
});

test('period loading supports short server pages and read-only supervisors without creating write controls', async () => {
  const x = attendanceTeamFixture({periodCardCount: 251, periodSignoffCount: 201, apiCap: 100, isAdmin: false, canEdit: false});
  const html = await x.render(); assert.ok(html.includes('2008.0')); assert.ok(html.includes('Solo consulta'));
  assert.ok(!x.events.some(e => ['sign', 'PeriodLock', 'PeriodForm'].includes(e.label)));
});

test('later-page failures and missing counts hide partial period totals and approval/closure controls', async () => {
  for (const options of [{periodPageError: 'tt_calculated_timecards'}, {periodPageError: 'tt_employee_period_signoffs'},
    {missingPeriodCount: true}, {emptyPeriodPage: true}]) {
    const x = attendanceTeamFixture({periodCardCount: 1501, periodSignoffCount: 1101, ...options});
    const html = await x.render();
    assert.ok(html.includes('No fue posible consultar el periodo completo'));
    assert.ok(!html.includes('Sin jornadas calculadas en el periodo'));
    assert.ok(!x.events.some(e => ['sign', 'PeriodLock'].includes(e.label)));
    assert.ok(html.includes('En turno ahora')); // Other panels remain available.
  }
});

test('bounded period reads reject oversized collections without returning an apparently empty period', async () => {
  for (const options of [{periodSignoffCount: 2000}, {periodCardCount: 50000}, {periodCardCount: 2000, distinctCardEmployees: true}]) {
    const x = attendanceTeamFixture(options), html = await x.render();
    assert.ok(html.includes('No fue posible consultar el periodo completo'));
    assert.ok(!x.events.some(e => ['sign', 'PeriodLock'].includes(e.label)));
  }
});
