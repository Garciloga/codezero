import test from 'node:test';
import assert from 'node:assert/strict';
import {settingsFixture, attendanceFixture, personFixture, org, member} from './helpers/server-page-fixtures.mjs';
const tick = () => new Promise(resolve => setImmediate(resolve));

test('supervisor configuration reads only the four collections used by its scheduling view', async t => {
  const x = settingsFixture(t), html = await x.render();
  assert.ok(html.includes('Turnos programados'));
  assert.ok(html.includes('Persona')); assert.ok(html.includes('Sucursal'));
  assert.ok(!html.includes('Agregar proyecto'));
  assert.deepEqual(x.calls.map(c => c.table).sort(), ['tt_branches', 'tt_employees', 'tt_organization_settings', 'tt_shifts_scheduled']);
  assert.equal(x.calls.find(c => c.table === 'tt_organization_settings').columns,
    'default_timezone,currency,week_starts_on,payroll_frequency,critical_no_show_minutes');
  for (const call of x.calls) assert.ok(call.filters.some(f => f.column === 'organization_id' && f.value === org));
});

test('administrator configuration keeps twelve collections; rejected edit permission starts no reads', async t => {
  const admin = settingsFixture(t, {isAdmin: true}); await admin.render();
  assert.equal(admin.calls.length, 12);
  const denied = settingsFixture(t, {canEdit: false});
  await assert.rejects(denied.render(), /NOT_FOUND/); assert.equal(denied.calls.length, 0);
});

test('new approval settings remain present and load alongside other authorized administration data', async t => {
  let release; const gate = new Promise(resolve => {release = resolve;}); t.after(() => release());
  const x = settingsFixture(t, {isAdmin: true, wait: query => query.table === 'tt_approval_settings' ? gate : Promise.resolve()});
  const pending = x.render(); await tick(); await tick();
  assert.equal(x.calls.length, 12);
  const htmlAfter = (release(), await pending);
  assert.ok(htmlAfter.includes('data-approval-settings'));
  assert.ok(htmlAfter.includes('data-presence-settings'));
  assert.ok(x.calls.find(c => c.table === 'tt_geofences').columns.includes('kind'));
});

test('attendance selects only visible-period signatures and skips an empty-period request', async t => {
  const x = attendanceFixture(t); await x.render();
  assert.equal(x.overtime[0].organizationId, org);
  assert.deepEqual(x.signed.map(p => p.status), ['EMPLOYEE_SIGNED', 'SUPERVISOR_APPROVED']);
  const query = x.calls.find(c => c.table === 'tt_employee_period_signoffs');
  assert.ok(query.filters.some(f => f.column === 'employee_id' && f.value === member));
  assert.deepEqual(query.filters.find(f => f.column === 'period_id').value, ['open-a', 'open-b']);
  const empty = attendanceFixture(t, {periods: false}); await empty.render();
  assert.equal(empty.calls.some(c => c.table === 'tt_employee_period_signoffs'), false);
  const outsideContract = attendanceFixture(t, {windowEnd: '2025-12-31'}); await outsideContract.render();
  assert.equal(outsideContract.signed.length, 0);
  assert.equal(outsideContract.overtime.length, 0);
  assert.equal(outsideContract.calls.some(c => c.table === 'tt_employee_period_signoffs'), false);
});

test('attendance retains confirmed signatures when employee history exceeds the Data API cap', async t => {
  const x = attendanceFixture(t, {cap: 1000}); await x.render();
  assert.deepEqual(x.signed.map(p => p.status), ['EMPLOYEE_SIGNED', 'SUPERVISOR_APPROVED']);
});

test('visible-period signatures do not wait for unrelated timecard reads', async t => {
  let release; const gate = new Promise(resolve => {release = resolve;}); t.after(() => release());
  const x = attendanceFixture(t, {wait: query => query.table === 'tt_calculated_timecards' ? gate : Promise.resolve()});
  const pending = x.render(); await tick(); await tick();
  assert.ok(x.calls.some(c => c.table === 'tt_employee_period_signoffs'));
  release(); await pending;
});

test('employee profile keeps submitted decisions, full unit reviews and per-person query filters', async t => {
  const x = personFixture(t), html = await x.render();
  assert.ok(html.includes('Expediente profesional 360')); assert.ok(html.includes('50%'));
  assert.equal(x.childProps['enterprise/draft-decision-review'].decisions[0].course_key, 'course');
  assert.equal(x.childProps['enterprise/draft-unit-review'].units[0].answers.length, 5);
  assert.equal(x.childProps['enterprise/draft-unit-review'].units[0].guide, 'Guía');
  for (const call of x.calls.filter(c => c.table.startsWith('organization_course') || c.table === 'learning_assignments')) {
    assert.ok(call.filters.some(f => f.column === 'organization_id' && f.value === org));
    assert.ok(call.filters.some(f => f.column === 'user_id' && f.value === member));
  }
});

test('all six independent profile reads begin before any first-wave read completes', async t => {
  let release; const gate = new Promise(resolve => {release = resolve;}); t.after(() => release());
  const x = personFixture(t, {wait: () => gate}); const pending = x.render();
  await tick();
  assert.deepEqual(x.calls.map(c => c.table).sort(), ['organization_course_decision_drafts', 'organization_course_practice_drafts', 'organization_teams']);
  for (const name of ['dossier', 'performance', 'training']) assert.ok(x.loaderCalls.includes(name));
  release(); await pending;
});

test('rejected profile access starts no admin/dossier reads; disabled modules stay unqueried', async t => {
  const denied = personFixture(t, {denied: true});
  await assert.rejects(denied.render(), /REDIRECT/); assert.deepEqual(denied.loaderCalls, []);
  const disabled = personFixture(t, {preview: false, training: false}); await disabled.render();
  assert.equal(disabled.calls.length, 0); assert.equal(disabled.loaderCalls.includes('admin'), false);
  assert.equal(disabled.loaderCalls.includes('training'), false);
});

test('direct managers retain reviews; an explicit team-view grant does not grant draft-answer access', async t => {
  const direct = personFixture(t, {role: 'manager', direct: true, training: false}); await direct.render();
  assert.equal(direct.childProps['enterprise/draft-unit-review'].units[0].answers.length, 5);
  const viewer = personFixture(t, {role: 'manager', explicitGrant: true, training: false}); await viewer.render();
  assert.equal(viewer.loaderCalls.includes('admin'), false);
  assert.equal(viewer.calls.some(c => c.table.startsWith('organization_course')), false);
  assert.ok(viewer.loaderCalls.includes('dossier'));
});
