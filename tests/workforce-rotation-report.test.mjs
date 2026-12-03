import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { departmentRows, previousPeriod, rotationDelta, rotationPeriod, summarizeRotationReadModel } from '../lib/workforce/rotation-report.mjs';

test('periods: month default, explicit month, inclusive ranges and bounds', () => {
  assert.deepEqual(rotationPeriod({}, '2026-11-27'), { from: '2026-11-01', to: '2026-12-01', month: '2026-11' });
  assert.deepEqual(rotationPeriod({ mes: '2026-01' }, '2026-11-27'), { from: '2026-01-01', to: '2026-02-01', month: '2026-01' });
  assert.equal(rotationPeriod({ mes: '2026-13' }, '2026-11-27').month, '2026-11');
  assert.deepEqual(rotationPeriod({ desde: '2026-01-01', hasta: '2026-03-31' }, '2026-11-27').to, '2026-04-01');
  assert.equal(rotationPeriod({ desde: '2026-03-01', hasta: '2026-02-01' }, 'x'), null);
  assert.equal(rotationPeriod({ desde: '2025-01-01', hasta: '2026-03-01' }, 'x'), null);
  assert.equal(rotationPeriod({ desde: '2026-02-30', hasta: '2026-03-01' }, 'x'), null);
});

test('previous comparable period', () => {
  assert.deepEqual(previousPeriod({ from: '2026-01-01', to: '2026-02-01', month: '2026-01' }), { from: '2025-12-01', to: '2026-01-01', month: '2025-12' });
  assert.deepEqual(previousPeriod({ from: '2026-03-01', to: '2026-03-11' }), { from: '2026-02-19', to: '2026-03-01' });
});

const period = { from: '2026-11-01', to: '2026-12-01', month: '2026-11' };
const model = (extra = {}) => ({ openingHeadcount: 10, closingHeadcount: 10, activeMembersWithoutContract: 0,
  events: [{ id: 'a:out', employeeId: 'u1', type: 'DEPARTURE', effectiveAtUtc: '2026-11-10T00:00:00.000Z' },
    { id: 'b:in', employeeId: 'u2', type: 'HIRE', effectiveAtUtc: '2026-11-12T00:00:00.000Z' }], ...extra });

test('read model feeds the engine; missing contracts are unavailable, never 0 %', () => {
  const ok = summarizeRotationReadModel('org', period, model());
  assert.equal(ok.status, 'AVAILABLE'); assert.equal(ok.rotationPercent, 10);
  const gap = summarizeRotationReadModel('org', period, model({ activeMembersWithoutContract: 3 }));
  assert.deepEqual([gap.status, gap.reason, gap.missing], ['UNAVAILABLE', 'MEMBERS_WITHOUT_CONTRACT', 3]);
  assert.equal(summarizeRotationReadModel('org', period, null).status, 'UNAVAILABLE');
  assert.equal(summarizeRotationReadModel('org', period, model({ closingHeadcount: 11 })).reason, 'HEADCOUNT_NOT_RECONCILED');
});

test('department rows and deltas', () => {
  const rows = departmentRows({ departments: [{ name: 'Ventas', openingHeadcount: 4, closingHeadcount: 4, hires: 1, rehires: 0, departures: 1 }, { name: 'Vacío', openingHeadcount: 0, closingHeadcount: 0, hires: 0, rehires: 0, departures: 0 }] });
  assert.equal(rows[0].rotationPercent, 25); assert.equal(rows[1].rotationPercent, null);
  assert.equal(rotationDelta({ status: 'AVAILABLE', rotationPercent: 12 }, { status: 'AVAILABLE', rotationPercent: 10 }), 2);
  assert.equal(rotationDelta({ status: 'AVAILABLE', rotationPercent: 12 }, { status: 'UNAVAILABLE' }), null);
});

test('dashboard is owner/admin only and reads through the service-role RPC', () => {
  const page = readFileSync(new URL('../app/teams/[organizationId]/rotacion/page.tsx', import.meta.url), 'utf8');
  assert.match(page, /if \(!session\?\.manager\) notFound\(\)/);
  assert.match(page, /rpc\("hr_workforce_rotation", \{ p_org: org, p_actor: session\.user\.id/);
  assert.match(page, /No se muestra 0 %/);
});
