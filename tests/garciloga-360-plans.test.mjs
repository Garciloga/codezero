import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANS, PLAN_CATALOG_STATUS, PROPOSED_PRICES_MXN, resolvePlan, accessDecision, decide360Cycle } from '../lib/commercial/garciloga-360-plans.mjs';

const ok = { contractStatus: 'active', seatStatus: 'active' };

test('catalog is a non-billable draft and prices still require owner approval', () => {
  assert.equal(PLAN_CATALOG_STATUS, 'draft_not_billable');
  assert.equal(PROPOSED_PRICES_MXN.status, 'requires_owner_approval');
  assert.deepEqual(Object.keys(PLANS).sort(), ['complete', 'core', 'empresa_free', 'growth', 'personal_aprende', 'personal_free', 'personal_profesional', 'workforce'].sort());
});

test('plans inherit rights upward and never lose a capability', () => {
  const order = ['empresa_free', 'core', 'workforce', 'growth', 'complete'];
  for (let i = 1; i < order.length; i++) {
    const lower = resolvePlan(order[i - 1]).entitlements, upper = resolvePlan(order[i]).entitlements;
    for (const e of lower) assert.ok(upper.includes(e), `${order[i]} must include ${e}`);
  }
  assert.deepEqual(resolvePlan('empresa_free').entitlements, []);
  assert.ok(resolvePlan('personal_profesional').entitlements.includes('academy'));
  assert.deepEqual(resolvePlan('core').reviewModes, ['90']);
  assert.deepEqual(resolvePlan('workforce').reviewModes, ['90', '180']);
  assert.ok(resolvePlan('growth').reviewModes.includes('360'));
  assert.deepEqual(resolvePlan('complete').reviewModes, ['90', '180', '270', '360']);
  assert.equal(resolvePlan('growth').included360CyclesPerYear, 1);
  assert.equal(resolvePlan('complete').included360CyclesPerYear, 2);
  assert.equal(resolvePlan('workforce').included360CyclesPerYear, 0);
});

test('same plan, different roles: different tools; admin-only tools never reach managers/employees', () => {
  const a = accessDecision({ planKey: 'complete', role: 'admin', ...ok });
  const m = accessDecision({ planKey: 'complete', role: 'manager', ...ok });
  const e = accessDecision({ planKey: 'complete', role: 'employee', ...ok });
  assert.notDeepEqual(a.tools, m.tools); assert.notDeepEqual(m.tools, e.tools);
  for (const t of ['screening', 'desempeno_admin', 'talent', 'ajustes', 'personas']) {
    assert.ok(a.tools.includes(t), 'admin has ' + t);
    assert.ok(!m.tools.includes(t) && !e.tools.includes(t), 'non-admin lacks ' + t);
  }
});

test('changing plan (contract update or other organization) changes the menu', () => {
  const core = accessDecision({ planKey: 'core', role: 'admin', ...ok }).tools;
  const growth = accessDecision({ planKey: 'growth', role: 'admin', ...ok }).tools;
  assert.ok(!core.includes('formacion') && growth.includes('formacion'));
  assert.ok(!core.includes('talent') && growth.includes('talent'));
});

test('a non-contracted module never appears as operational', () => {
  const free = accessDecision({ planKey: 'empresa_free', role: 'admin', ...ok });
  assert.deepEqual(free.entitlements, []);
  for (const t of ['ausencias', 'asistencia', 'desempeno', 'screening', 'formacion', 'talent']) assert.ok(!free.tools.includes(t), t);
  assert.equal(free.premium, false);
});

test('fail-closed: suspended, cancelled, unknown contract and connection errors grant no premium', () => {
  for (const contractStatus of ['suspended', 'cancelled', 'unknown', undefined, null]) {
    const d = accessDecision({ planKey: 'complete', role: 'admin', contractStatus, seatStatus: 'active' });
    assert.equal(d.premium, false); assert.deepEqual(d.entitlements, []); assert.match(d.reason, /^contract_/);
  }
  const net = accessDecision({ planKey: 'complete', role: 'admin', ...ok, connectionError: true });
  assert.equal(net.premium, false); assert.equal(net.reason, 'connection_error'); assert.deepEqual(net.entitlements, []);
  const unknownPlan = accessDecision({ planKey: 'platinum', role: 'admin', ...ok });
  assert.equal(unknownPlan.premium, false); assert.equal(unknownPlan.reason, 'unknown_plan');
});

test('seats: active and extended grant the plan; unassigned and expired do not', () => {
  assert.equal(accessDecision({ planKey: 'growth', role: 'employee', contractStatus: 'active', seatStatus: 'active' }).premium, true);
  assert.equal(accessDecision({ planKey: 'growth', role: 'employee', contractStatus: 'active', seatStatus: 'extended' }).premium, true);
  assert.equal(accessDecision({ planKey: 'growth', role: 'employee', contractStatus: 'active', seatStatus: 'unassigned' }).reason, 'seat_unassigned');
  assert.equal(accessDecision({ planKey: 'growth', role: 'employee', contractStatus: 'active', seatStatus: 'expired' }).reason, 'seat_expired');
  assert.deepEqual(accessDecision({ planKey: 'growth', role: 'employee', contractStatus: 'active', seatStatus: 'expired' }).entitlements, []);
});

test('guests and unknown roles get no tools', () => {
  for (const role of ['guest', undefined, 'superuser']) {
    const d = accessDecision({ planKey: 'complete', role, ...ok });
    assert.deepEqual(d.tools, []); assert.deepEqual(d.entitlements, []); assert.equal(d.premium, false);
  }
});

test('Cert 3: thresholds 11..101 and no individual 360', () => {
  assert.throws(() => decide360Cycle({ planKey: 'workforce', evaluatedPeople: 11, licensedSeats: 50 }), /360_GROUP_MIN_12/);
  assert.throws(() => decide360Cycle({ planKey: 'complete', evaluatedPeople: 1, licensedSeats: 50 }), /360_GROUP_MIN_12/);
  const expect = { 12: 'team', 13: 'business', 21: 'business', 22: 'corporate', 45: 'corporate', 46: 'enterprise', 100: 'enterprise' };
  for (const [n, pkg] of Object.entries(expect)) {
    const d = decide360Cycle({ planKey: 'workforce', evaluatedPeople: Number(n), licensedSeats: 200 });
    assert.equal(d.charge, true); assert.equal(d.quote.packageKey, pkg, n);
  }
  assert.throws(() => decide360Cycle({ planKey: 'workforce', evaluatedPeople: 101, licensedSeats: 200 }), /MULTIPLE_CYCLES/);
});

test('Cert 3: a cycle included in Growth/Complete is not charged; beyond the allowance it is', () => {
  const g1 = decide360Cycle({ planKey: 'growth', evaluatedPeople: 30, licensedSeats: 40, includedCyclesUsedThisYear: 0 });
  assert.equal(g1.charge, false); assert.equal(g1.source, 'included_in_plan'); assert.equal(g1.remainingIncludedAfter, 0);
  const g2 = decide360Cycle({ planKey: 'growth', evaluatedPeople: 30, licensedSeats: 40, includedCyclesUsedThisYear: 1 });
  assert.equal(g2.charge, true); assert.equal(g2.quote.packageKey, 'corporate');
  assert.equal(decide360Cycle({ planKey: 'complete', evaluatedPeople: 30, licensedSeats: 40, includedCyclesUsedThisYear: 1 }).charge, false);
  assert.equal(decide360Cycle({ planKey: 'complete', evaluatedPeople: 30, licensedSeats: 40, includedCyclesUsedThisYear: 2 }).charge, true);
});

test('included cycle requires the evaluated people to be licensed; managed (human) service is always separate', () => {
  assert.equal(decide360Cycle({ planKey: 'complete', evaluatedPeople: 30, licensedSeats: 20 }).charge, true);
  const managed = decide360Cycle({ planKey: 'complete', evaluatedPeople: 30, licensedSeats: 40, variant: 'managed_standard' });
  assert.equal(managed.charge, true); assert.equal(managed.quote.variant, 'managed_standard');
  assert.equal(decide360Cycle({ planKey: 'core', evaluatedPeople: 12, licensedSeats: 20 }).charge, true);
});
